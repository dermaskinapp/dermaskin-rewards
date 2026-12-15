-- Step 4: corrections, refunds and paper card transfers (BUILD_BRIEF section 3).
--
-- Any staff member can do these; a reason is always required and every action
-- is written to the audit log. Paper transfers of more than 5 stamps need the
-- manager code (checked here, attempts are rate-limited by try_manager_code).

-- ---------------------------------------------------------------------------
-- A used reward whose stamps are later refunded is "absorbed" by the clinic.
-- It is then also marked withdrawn, which frees that card so the patient
-- earns a fresh £50 when they genuinely fill it again.
-- ---------------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.rewards'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%used_at IS NULL%withdrawn_at IS NULL%'
  loop
    execute format('alter table public.rewards drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.rewards add constraint rewards_used_or_withdrawn
  check (used_at is null or withdrawn_at is null or absorbed_at is not null);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Issue one £50 reward for each card completed between two stamp totals.
create function private.issue_card_rewards(
  p_patient_id uuid, p_old_total int, p_new_total int, p_visit_id uuid
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_issued int := 0;
  v_count int;
  g int;
begin
  for g in select generate_series(p_old_total / 10 + 1, p_new_total / 10) loop
    insert into public.rewards (patient_id, card_number, value_pence, issued_at, expires_at, issued_visit_id)
    values (p_patient_id, g, 5000, now(), now() + interval '6 months', p_visit_id)
    on conflict (patient_id, card_number) where withdrawn_at is null do nothing;
    get diagnostics v_count = row_count;
    v_issued := v_issued + v_count;
  end loop;
  return v_issued;
end;
$$;

-- After stamps are taken away: any reward for a card the patient no longer
-- has completed is withdrawn if unused, or absorbed (and logged) if used.
create function private.reconcile_rewards(
  p_patient_id uuid, p_staff_id uuid, p_staff_name text, p_site_id uuid, p_reason text, p_visit_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_completed int;
  v_withdrawn int := 0;
  v_absorbed int := 0;
  r record;
begin
  select stamps_total / 10 into v_completed from public.patients where id = p_patient_id;
  for r in
    select * from public.rewards
     where patient_id = p_patient_id and card_number > v_completed and withdrawn_at is null
     order by card_number
  loop
    if r.used_at is null then
      update public.rewards
         set withdrawn_at = now(), withdrawn_reason = 'Stamps removed: ' || p_reason
       where id = r.id;
      v_withdrawn := v_withdrawn + 1;
      insert into public.audit_log (staff_id, staff_name, site_id, action, patient_id, visit_id, reason, details)
      values (p_staff_id, p_staff_name, p_site_id, 'reward_withdrawn', p_patient_id, p_visit_id, p_reason,
              jsonb_build_object('reward_id', r.id, 'card_number', r.card_number, 'value_pence', r.value_pence));
    else
      update public.rewards
         set absorbed_at = now(), withdrawn_at = now(),
             withdrawn_reason = 'Already used; clinic absorbed it. Stamps removed: ' || p_reason
       where id = r.id;
      v_absorbed := v_absorbed + 1;
      insert into public.audit_log (staff_id, staff_name, site_id, action, patient_id, visit_id, reason, details)
      values (p_staff_id, p_staff_name, p_site_id, 'reward_absorbed', p_patient_id, p_visit_id, p_reason,
              jsonb_build_object('reward_id', r.id, 'card_number', r.card_number, 'value_pence', r.value_pence,
                                 'used_visit_id', r.used_visit_id));
    end if;
  end loop;
  return jsonb_build_object('rewards_withdrawn', v_withdrawn, 'rewards_absorbed', v_absorbed);
end;
$$;

-- Common checks: active staff, active site, patient locked for the change.
create function private.correction_start(p_patient_id uuid, p_site_id uuid, p_staff_id uuid, p_reason text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select display_name into v_name from public.staff where id = p_staff_id and active;
  if not found then raise exception 'staff_not_allowed'; end if;
  perform 1 from public.sites where id = p_site_id and active;
  if not found then raise exception 'site_not_found'; end if;
  perform 1 from public.patients where id = p_patient_id for update;
  if not found then raise exception 'patient_not_found'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required'; end if;
  return v_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Remove stamps given by mistake
-- ---------------------------------------------------------------------------
create function public.remove_stamps(
  p_patient_id uuid, p_site_id uuid, p_staff_id uuid, p_stamps int, p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := private.correction_start(p_patient_id, p_site_id, p_staff_id, p_reason);
  v_reason text := btrim(p_reason);
  v_total int;
  v_result jsonb;
begin
  select stamps_total into v_total from public.patients where id = p_patient_id;
  if p_stamps is null or p_stamps < 1 or p_stamps > 60 then raise exception 'invalid_stamps'; end if;
  if p_stamps > v_total then raise exception 'not_enough_stamps'; end if;

  insert into public.stamp_entries (patient_id, kind, stamps, uk_date, site_id, staff_id, reason)
  values (p_patient_id, 'removal', -p_stamps, (now() at time zone 'Europe/London')::date,
          p_site_id, p_staff_id, v_reason);

  v_result := private.reconcile_rewards(p_patient_id, p_staff_id, v_name, p_site_id, v_reason, null);

  insert into public.audit_log (staff_id, staff_name, site_id, action, patient_id, reason, details)
  values (p_staff_id, v_name, p_site_id, 'stamps_removed', p_patient_id, v_reason,
          jsonb_build_object('stamps', p_stamps, 'stamps_total', v_total - p_stamps) || v_result);

  return jsonb_build_object('stamps_removed', p_stamps, 'stamps_total', v_total - p_stamps,
                            'on_card', (v_total - p_stamps) % 10) || v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Paper card transfer (more than 5 stamps needs the manager code)
-- ---------------------------------------------------------------------------
create function public.transfer_paper_stamps(
  p_patient_id uuid, p_site_id uuid, p_staff_id uuid, p_stamps int, p_reason text,
  p_manager_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := private.correction_start(p_patient_id, p_site_id, p_staff_id, p_reason);
  v_reason text := btrim(p_reason);
  v_total int;
  v_code_used boolean := false;
  v_issued int;
begin
  select stamps_total into v_total from public.patients where id = p_patient_id;
  if p_stamps is null or p_stamps < 1 or p_stamps > 30 then raise exception 'invalid_stamps'; end if;
  if p_stamps > 5 then
    if p_manager_code is null or not public.check_manager_code(p_manager_code) then
      raise exception 'manager_code_required';
    end if;
    v_code_used := true;
  end if;

  insert into public.stamp_entries (patient_id, kind, stamps, uk_date, site_id, staff_id, reason, manager_code_used)
  values (p_patient_id, 'paper_transfer', p_stamps, (now() at time zone 'Europe/London')::date,
          p_site_id, p_staff_id, v_reason, v_code_used);

  v_issued := private.issue_card_rewards(p_patient_id, v_total, v_total + p_stamps, null);

  insert into public.audit_log (staff_id, staff_name, site_id, action, patient_id, reason, manager_code_used, details)
  values (p_staff_id, v_name, p_site_id, 'paper_transfer', p_patient_id, v_reason, v_code_used,
          jsonb_build_object('stamps', p_stamps, 'stamps_total', v_total + p_stamps, 'rewards_issued', v_issued));

  return jsonb_build_object('stamps_added', p_stamps, 'stamps_total', v_total + p_stamps,
                            'on_card', (v_total + p_stamps) % 10, 'rewards_issued', v_issued,
                            'manager_code_used', v_code_used);
end;
$$;

-- ---------------------------------------------------------------------------
-- Refund a visit
--   * the visit's stamps are removed;
--   * rewards, offers and vouchers taken off that bill are given back
--     (they keep their original use-by dates);
--   * rewards for cards no longer complete: withdrawn if unused, else absorbed;
--   * a friend's referred visit: the referrer's thank-you voucher is withdrawn
--     if unused, else absorbed. The friend's welcome coupon is given back.
-- ---------------------------------------------------------------------------
create function public.refund_visit(
  p_visit_id uuid, p_site_id uuid, p_staff_id uuid, p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit public.visits%rowtype;
  v_name text;
  v_reason text := btrim(p_reason);
  v_total int;
  v_remove int;
  v_restored int := 0;
  v_count int;
  v_thank_you text := null;
  v_result jsonb;
  r record;
  t record;
begin
  select * into v_visit from public.visits where id = p_visit_id;
  if not found then raise exception 'visit_not_found'; end if;
  v_name := private.correction_start(v_visit.patient_id, p_site_id, p_staff_id, p_reason);
  -- Re-read under the patient lock so two refunds cannot both succeed.
  select * into v_visit from public.visits where id = p_visit_id;
  if v_visit.refunded_at is not null then raise exception 'already_refunded'; end if;

  select stamps_total into v_total from public.patients where id = v_visit.patient_id;
  -- If some of these stamps were already removed by hand, never go below 0.
  v_remove := least(v_visit.stamps, v_total);
  if v_remove > 0 then
    insert into public.stamp_entries (patient_id, visit_id, kind, stamps, uk_date, site_id, staff_id, reason)
    values (v_visit.patient_id, p_visit_id, 'refund', -v_remove, (now() at time zone 'Europe/London')::date,
            p_site_id, p_staff_id, v_reason);
  end if;

  update public.visits
     set refunded_at = now(), refunded_by = p_staff_id, refund_reason = v_reason
   where id = p_visit_id;

  -- Give back what was taken off this bill.
  update public.rewards set used_at = null, used_visit_id = null
   where used_visit_id = p_visit_id and absorbed_at is null;
  get diagnostics v_count = row_count; v_restored := v_restored + v_count;
  update public.patient_offers set used_at = null, used_visit_id = null where used_visit_id = p_visit_id;
  get diagnostics v_count = row_count; v_restored := v_restored + v_count;

  for r in select * from public.vouchers where used_visit_id = p_visit_id loop
    update public.vouchers set used_at = null, used_visit_id = null where id = r.id;
    v_restored := v_restored + 1;
    if r.kind = 'welcome' and r.referral_id is not null then
      -- The referrer's thank-you for this friend.
      for t in select * from public.vouchers
                where referral_id = r.referral_id and kind = 'thank_you' and withdrawn_at is null
      loop
        if t.used_at is null then
          update public.vouchers
             set withdrawn_at = now(), withdrawn_reason = 'Friend''s visit refunded: ' || v_reason
           where id = t.id;
          v_thank_you := 'withdrawn';
          insert into public.audit_log (staff_id, staff_name, site_id, action, patient_id, visit_id, reason, details)
          values (p_staff_id, v_name, p_site_id, 'voucher_withdrawn', t.patient_id, p_visit_id, v_reason,
                  jsonb_build_object('voucher_id', t.id, 'kind', t.kind, 'value_pence', t.value_pence));
        elsif t.absorbed_at is null then
          update public.vouchers set absorbed_at = now() where id = t.id;
          v_thank_you := 'absorbed';
          insert into public.audit_log (staff_id, staff_name, site_id, action, patient_id, visit_id, reason, details)
          values (p_staff_id, v_name, p_site_id, 'voucher_absorbed', t.patient_id, p_visit_id, v_reason,
                  jsonb_build_object('voucher_id', t.id, 'kind', t.kind, 'value_pence', t.value_pence,
                                     'used_visit_id', t.used_visit_id));
        end if;
      end loop;
    end if;
  end loop;

  v_result := private.reconcile_rewards(v_visit.patient_id, p_staff_id, v_name, p_site_id, v_reason, p_visit_id);

  insert into public.audit_log (staff_id, staff_name, site_id, action, patient_id, visit_id, reason, details)
  values (p_staff_id, v_name, p_site_id, 'visit_refunded', v_visit.patient_id, p_visit_id, v_reason,
          jsonb_build_object('stamps_removed', v_remove, 'items_restored', v_restored,
                             'thank_you_voucher', v_thank_you, 'visit_site_id', v_visit.site_id,
                             'visit_date', v_visit.uk_date, 'total_pence', v_visit.total_pence) || v_result);

  return jsonb_build_object('stamps_removed', v_remove, 'stamps_total', v_total - v_remove,
                            'on_card', (v_total - v_remove) % 10, 'items_restored', v_restored,
                            'thank_you_voucher', v_thank_you) || v_result;
end;
$$;

revoke all on function private.issue_card_rewards(uuid, int, int, uuid) from public, anon, authenticated;
revoke all on function private.reconcile_rewards(uuid, uuid, text, uuid, text, uuid) from public, anon, authenticated;
revoke all on function private.correction_start(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.remove_stamps(uuid, uuid, uuid, int, text) from public, anon, authenticated;
revoke all on function public.transfer_paper_stamps(uuid, uuid, uuid, int, text, text) from public, anon, authenticated;
revoke all on function public.refund_visit(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.remove_stamps(uuid, uuid, uuid, int, text) to service_role;
grant execute on function public.transfer_paper_stamps(uuid, uuid, uuid, int, text, text) to service_role;
grant execute on function public.refund_visit(uuid, uuid, uuid, text) to service_role;
