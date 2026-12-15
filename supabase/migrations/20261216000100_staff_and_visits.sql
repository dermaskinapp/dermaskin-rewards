-- Step 3: staff logins and the visit transaction.

-- ---------------------------------------------------------------------------
-- Staff rows exist before anyone signs in (allow-list by email). The Supabase
-- Auth user is linked on first sign-in.
-- ---------------------------------------------------------------------------
alter table public.staff drop constraint staff_id_fkey;
alter table public.staff alter column id set default gen_random_uuid();
alter table public.staff add column user_id uuid unique references auth.users (id) on delete set null;
update public.staff set user_id = id where user_id is null
  and exists (select 1 from auth.users u where u.id = staff.id);

create or replace function private.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = auth.uid() and s.active);
$$;

create or replace function private.is_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff s where s.user_id = auth.uid() and s.active and s.role = 'manager'
  );
$$;

-- Phase 1 logins (agreed 2026-12-14): one shared reception login, one manager.
insert into public.staff (display_name, email, role)
select v.display_name, v.email, v.role::public.staff_role
  from (values
    ('Receptionist', 'manchester@dermaskin.co.uk', 'receptionist'),
    ('Dr Vik', 'vik@dermaskin.co.uk', 'manager')
  ) as v (display_name, email, role)
 where not exists (select 1 from public.staff s where lower(s.email) = lower(v.email));

-- Link a signed-in Auth user to their staff row (first sign-in), or confirm it.
create function public.link_staff_login(p_user_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.staff
     set user_id = p_user_id
   where lower(email) = lower(btrim(p_email)) and active and user_id is null;

  select id into v_id
    from public.staff
   where lower(email) = lower(btrim(p_email)) and active and user_id = p_user_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Manager code attempts: wrong codes are logged; 5 wrong in 15 minutes from
-- the same login locks it for the rest of that window.
-- ---------------------------------------------------------------------------
create function public.try_manager_code(p_staff_id uuid, p_site_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_failures int;
  v_name text;
begin
  select count(*) into v_failures
    from public.audit_log
   where action = 'manager_code_failed'
     and staff_id = p_staff_id
     and created_at > now() - interval '15 minutes';
  if v_failures >= 5 then
    raise exception 'manager_code_locked';
  end if;

  if public.check_manager_code(coalesce(p_code, '')) then
    return true;
  end if;

  select display_name into v_name from public.staff where id = p_staff_id;
  insert into public.audit_log (staff_id, staff_name, site_id, action)
  values (p_staff_id, v_name, p_site_id, 'manager_code_failed');
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- Record a visit: the single source of truth for stamp, discount and
-- redemption maths. Runs in one transaction with the patient row locked, so
-- two staff cannot double-stamp the same patient at once.
--
-- Rules (BUILD_BRIEF section 3):
--   paid    = max(total - sum of redeemed £ items, 0)
--   earned  = floor(paid / £80)
--   stamps  = min(earned, 6 - stamps already given today (UK date, all sites))
--   stamps > 5 in one visit needs the manager code
--   each completed card of 10 issues a £50 reward, valid 6 months
--   referral vouchers: £120+ total before discounts, treatment confirmed;
--   the welcome coupon also needs "confirmed new patient"; redeeming it
--   issues the referrer's £20 thank-you voucher
-- Errors are raised with a short code as the message (mapped to plain
-- English in the app).
-- ---------------------------------------------------------------------------
create function public.record_visit(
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

revoke all on function public.link_staff_login(uuid, text) from public, anon, authenticated;
revoke all on function public.try_manager_code(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.record_visit(uuid, uuid, uuid, int, uuid[], uuid[], uuid[], boolean, boolean, text)
  from public, anon, authenticated;
grant execute on function public.link_staff_login(uuid, text) to service_role;
grant execute on function public.try_manager_code(uuid, uuid, text) to service_role;
grant execute on function public.record_visit(uuid, uuid, uuid, int, uuid[], uuid[], uuid[], boolean, boolean, text)
  to service_role;
