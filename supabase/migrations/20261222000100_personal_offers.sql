-- Personal offers: the manager sends a one-off £ offer to one chosen patient
-- (e.g. friends and family, or a thank-you to a great referrer).
--   * Manager only; same wording check as the other offers.
--   * A visit where a personal offer is used earns no stamps.
--   * Goes to the patient even if they switched general offers off: it is a
--     personal arrangement, shown only in their app.
-- Safe to run once. It adds things and changes no existing data.

alter type public.offer_template_key add value if not exists 'custom';

-- Personal offers have no template, so a batch's key no longer has to match one.
alter table public.offer_batches drop constraint if exists offer_batches_template_key_fkey;

alter table public.patient_offers add column if not exists no_stamps boolean not null default false;

-- ---------------------------------------------------------------------------
-- Send a personal offer to one patient
-- ---------------------------------------------------------------------------
create or replace function public.send_custom_offer(
  p_staff_id uuid, p_site_id uuid, p_patient_id uuid, p_name text, p_message text,
  p_value_pence int, p_activate_days int, p_use_days int
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff public.staff%rowtype;
  v_patient public.patients%rowtype;
  v_name text := btrim(coalesce(p_name, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_batch uuid;
  v_offer uuid;
begin
  select * into v_staff from public.staff where id = p_staff_id and active;
  if not found then raise exception 'staff_not_allowed'; end if;
  if v_staff.role <> 'manager' then raise exception 'manager_only'; end if;
  perform 1 from public.sites where id = p_site_id and active;
  if not found then raise exception 'site_not_found'; end if;
  select * into v_patient from public.patients where id = p_patient_id and deletion_requested_at is null;
  if not found then raise exception 'patient_not_found'; end if;

  if char_length(v_name) not between 3 and 60 then raise exception 'invalid_name'; end if;
  if char_length(v_message) not between 10 and 300 then raise exception 'invalid_message'; end if;
  if not private.offer_wording_ok(v_name) or not private.offer_wording_ok(v_message) then
    raise exception 'wording_not_allowed';
  end if;
  if p_value_pence is null or p_value_pence not between 100 and 50000 then raise exception 'invalid_value'; end if;
  if p_activate_days is null or p_activate_days not between 1 and 365
     or p_use_days is null or p_use_days not between 1 and 365 then
    raise exception 'invalid_days';
  end if;

  insert into public.offer_batches
    (template_key, name, patient_message, value_pence, activate_days, use_days, period_key,
     approved_by, approved_at, site_id, recipient_count)
  values
    ('custom', v_name, v_message, p_value_pence, p_activate_days, p_use_days, null,
     p_staff_id, now(), p_site_id, 1)
  returning id into v_batch;

  insert into public.patient_offers
    (patient_id, batch_id, template_key, period_key, name, patient_message, value_pence,
     sent_at, activate_by, use_days, no_stamps)
  values
    (p_patient_id, v_batch, 'custom', null, v_name, v_message, p_value_pence,
     now(), now() + make_interval(days => p_activate_days), p_use_days, true)
  returning id into v_offer;

  insert into public.audit_log (staff_id, staff_name, site_id, patient_id, action, details)
  values (p_staff_id, v_staff.display_name, p_site_id, p_patient_id, 'custom_offer_sent',
          jsonb_build_object('batch_id', v_batch, 'offer_id', v_offer, 'name', v_name,
                             'value_pence', p_value_pence, 'activate_days', p_activate_days,
                             'use_days', p_use_days));

  return jsonb_build_object('offer_id', v_offer, 'batch_id', v_batch);
end;
$$;

revoke all on function public.send_custom_offer(uuid, uuid, uuid, text, text, int, int, int)
  from public, anon, authenticated;
grant execute on function public.send_custom_offer(uuid, uuid, uuid, text, text, int, int, int) to service_role;

-- ---------------------------------------------------------------------------
-- Visits: same as before, plus "personal offer used -> no stamps".
-- ---------------------------------------------------------------------------
create or replace function public.record_visit(
  p_patient_id uuid,
  p_site_id uuid,
  p_staff_id uuid,
  p_total_pence int,
  p_reward_ids uuid[] default '{}',
  p_offer_ids uuid[] default '{}',
  p_voucher_ids uuid[] default '{}',
  p_confirmed_new_patient boolean default false,
  p_voucher_treatment_confirmed boolean default false,
  p_manager_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_pence_per_stamp constant int := 8000;
  c_daily_cap constant int := 6;
  c_code_above constant int := 5;
  c_card constant int := 10;

  v_now timestamptz := now();
  v_today date := (now() at time zone 'Europe/London')::date;
  v_staff public.staff%rowtype;
  v_patient public.patients%rowtype;
  v_reward_ids uuid[] := array(select distinct x from unnest(coalesce(p_reward_ids, '{}')) x);
  v_offer_ids uuid[] := array(select distinct x from unnest(coalesce(p_offer_ids, '{}')) x);
  v_voucher_ids uuid[] := array(select distinct x from unnest(coalesce(p_voucher_ids, '{}')) x);
  v_discount int := 0;
  v_paid int;
  v_earned int;
  v_today_before int;
  v_stamps int;
  v_code_used boolean := false;
  v_visit_id uuid;
  v_new_total int;
  v_rewards_issued int := 0;
  v_count int;
  v_thank_you_to text := null;
  v_referrer uuid;
  r record;
begin
  if p_total_pence is null or p_total_pence < 0 or p_total_pence > 10000000 then
    raise exception 'invalid_total';
  end if;

  select * into v_staff from public.staff where id = p_staff_id and active;
  if not found then raise exception 'staff_not_allowed'; end if;
  perform 1 from public.sites where id = p_site_id and active;
  if not found then raise exception 'site_not_found'; end if;
  select * into v_patient from public.patients where id = p_patient_id for update;
  if not found then raise exception 'patient_not_found'; end if;

  -- £50 rewards ---------------------------------------------------------------
  select count(*), coalesce(sum(value_pence), 0) into v_count, v_discount
    from public.rewards
   where id = any (v_reward_ids) and patient_id = p_patient_id
     and used_at is null and withdrawn_at is null and expires_at > v_now;
  if v_count <> cardinality(v_reward_ids) then raise exception 'reward_not_available'; end if;

  -- Offers (must be activated and within their use-by date) -------------------
  select count(*) into v_count
    from public.patient_offers
   where id = any (v_offer_ids) and patient_id = p_patient_id
     and activated_at is not null and used_at is null and withdrawn_at is null and use_by > v_now;
  if v_count <> cardinality(v_offer_ids) then raise exception 'offer_not_available'; end if;
  v_discount := v_discount + coalesce(
    (select sum(value_pence) from public.patient_offers where id = any (v_offer_ids)), 0);

  -- Vouchers ------------------------------------------------------------------
  select count(*) into v_count
    from public.vouchers
   where id = any (v_voucher_ids) and patient_id = p_patient_id
     and used_at is null and withdrawn_at is null and expires_at > v_now;
  if v_count <> cardinality(v_voucher_ids) then raise exception 'voucher_not_available'; end if;
  if cardinality(v_voucher_ids) > 0 then
    if exists (select 1 from public.vouchers
                where id = any (v_voucher_ids) and p_total_pence < min_total_pence) then
      raise exception 'voucher_minimum_not_met';
    end if;
    if not p_voucher_treatment_confirmed then
      raise exception 'voucher_treatment_not_confirmed';
    end if;
    if exists (select 1 from public.vouchers where id = any (v_voucher_ids) and kind = 'welcome')
       and not p_confirmed_new_patient then
      raise exception 'new_patient_not_confirmed';
    end if;
    v_discount := v_discount + coalesce(
      (select sum(value_pence) from public.vouchers where id = any (v_voucher_ids)), 0);
  end if;

  -- Stamps --------------------------------------------------------------------
  v_paid := greatest(p_total_pence - v_discount, 0);
  v_earned := v_paid / c_pence_per_stamp;
  -- A personal (custom) offer used on this visit means no stamps for the visit
  -- (owner's decision, 2026-12-16).
  if exists (select 1 from public.patient_offers where id = any (v_offer_ids) and no_stamps) then
    v_earned := 0;
  end if;

  select coalesce(sum(se.stamps), 0) into v_today_before
    from public.stamp_entries se
    join public.visits v on v.id = se.visit_id
   where se.patient_id = p_patient_id and se.kind = 'visit'
     and se.uk_date = v_today and v.refunded_at is null;

  v_stamps := least(v_earned, greatest(c_daily_cap - v_today_before, 0));

  if v_stamps > c_code_above then
    if p_manager_code is null or not public.check_manager_code(p_manager_code) then
      raise exception 'manager_code_required';
    end if;
    v_code_used := true;
  end if;

  -- Write ---------------------------------------------------------------------
  insert into public.visits
    (patient_id, site_id, staff_id, visited_at, uk_date, total_pence, discount_pence,
     paid_pence, stamps, manager_code_used, confirmed_new_patient)
  values
    (p_patient_id, p_site_id, p_staff_id, v_now, v_today, p_total_pence, v_discount,
     v_paid, v_stamps, v_code_used, coalesce(p_confirmed_new_patient, false))
  returning id into v_visit_id;

  if v_stamps > 0 then
    insert into public.stamp_entries
      (patient_id, visit_id, kind, stamps, uk_date, site_id, staff_id, manager_code_used)
    values
      (p_patient_id, v_visit_id, 'visit', v_stamps, v_today, p_site_id, p_staff_id, v_code_used);
  end if;

  v_new_total := v_patient.stamps_total + v_stamps;

  -- One £50 reward per newly completed card.
  for r in select g as card_number
             from generate_series(v_patient.stamps_total / c_card + 1, v_new_total / c_card) g
  loop
    insert into public.rewards (patient_id, card_number, value_pence, issued_at, expires_at, issued_visit_id)
    values (p_patient_id, r.card_number, 5000, v_now, v_now + interval '6 months', v_visit_id)
    on conflict (patient_id, card_number) where withdrawn_at is null do nothing;
    get diagnostics v_count = row_count;
    v_rewards_issued := v_rewards_issued + v_count;
  end loop;

  -- Mark redeemed items used and record what was taken off the bill.
  update public.rewards set used_at = v_now, used_visit_id = v_visit_id where id = any (v_reward_ids);
  insert into public.visit_redemptions (visit_id, item_type, reward_id, value_pence)
  select v_visit_id, 'reward', id, value_pence from public.rewards where id = any (v_reward_ids);

  update public.patient_offers set used_at = v_now, used_visit_id = v_visit_id where id = any (v_offer_ids);
  insert into public.visit_redemptions (visit_id, item_type, offer_id, value_pence)
  select v_visit_id, 'offer', id, value_pence from public.patient_offers where id = any (v_offer_ids);

  update public.vouchers set used_at = v_now, used_visit_id = v_visit_id where id = any (v_voucher_ids);
  insert into public.visit_redemptions (visit_id, item_type, voucher_id, value_pence)
  select v_visit_id, 'voucher', id, value_pence from public.vouchers where id = any (v_voucher_ids);

  -- Friend's welcome coupon used: confirm the referral, thank the referrer.
  for r in select vo.referral_id
             from public.vouchers vo
            where vo.id = any (v_voucher_ids) and vo.kind = 'welcome' and vo.referral_id is not null
  loop
    update public.referrals
       set confirmed_new_patient_at = v_now, confirmed_by = p_staff_id
     where id = r.referral_id and confirmed_new_patient_at is null;
    select referrer_id into v_referrer from public.referrals where id = r.referral_id;
    if v_referrer is not null then
      insert into public.vouchers (patient_id, kind, referral_id, value_pence, min_total_pence, issued_at, expires_at)
      values (v_referrer, 'thank_you', r.referral_id, 2000, 12000, v_now, v_now + interval '3 months')
      on conflict (referral_id, kind) where referral_id is not null and withdrawn_at is null do nothing;
      get diagnostics v_count = row_count;
      if v_count > 0 then
        select split_part(full_name, ' ', 1) into v_thank_you_to from public.patients where id = v_referrer;
      end if;
    end if;
  end loop;

  update public.patients set last_visit_at = v_now where id = p_patient_id;

  insert into public.audit_log
    (staff_id, staff_name, site_id, action, patient_id, visit_id, manager_code_used, details)
  values
    (p_staff_id, v_staff.display_name, p_site_id, 'visit_recorded', p_patient_id, v_visit_id, v_code_used,
     jsonb_build_object(
       'total_pence', p_total_pence, 'discount_pence', v_discount, 'paid_pence', v_paid,
       'stamps_earned', v_earned, 'stamps_given', v_stamps, 'stamps_today_before', v_today_before,
       'rewards_issued', v_rewards_issued,
       'reward_ids', to_jsonb(v_reward_ids), 'offer_ids', to_jsonb(v_offer_ids),
       'voucher_ids', to_jsonb(v_voucher_ids),
       'confirmed_new_patient', coalesce(p_confirmed_new_patient, false),
       'thank_you_voucher_issued', v_thank_you_to is not null));

  return jsonb_build_object(
    'visit_id', v_visit_id,
    'total_pence', p_total_pence,
    'discount_pence', v_discount,
    'paid_pence', v_paid,
    'stamps_earned', v_earned,
    'stamps_given', v_stamps,
    'stamps_today_before', v_today_before,
    'capped', v_stamps < v_earned,
    'manager_code_used', v_code_used,
    'rewards_issued', v_rewards_issued,
    'stamps_total', v_new_total,
    'on_card', v_new_total % c_card,
    'thank_you_voucher_to', v_thank_you_to
  );
end;
$$;
