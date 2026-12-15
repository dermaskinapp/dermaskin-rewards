-- Owner decision (2026-12-15): refunding a visit does NOT give back a £50
-- reward, offer or voucher used on that bill; they stay used. Everything else
-- about refunds is unchanged.

create or replace function public.refund_visit(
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

  -- Rewards, offers and vouchers used on this bill stay used (owner's
  -- decision, 2026-12-15). A friend's welcome coupon used here still affects
  -- the referrer: their thank-you is withdrawn if unused, else absorbed.
  for r in select * from public.vouchers
            where used_visit_id = p_visit_id and kind = 'welcome' and referral_id is not null
  loop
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
  end loop;

  v_result := private.reconcile_rewards(v_visit.patient_id, p_staff_id, v_name, p_site_id, v_reason, p_visit_id);

  insert into public.audit_log (staff_id, staff_name, site_id, action, patient_id, visit_id, reason, details)
  values (p_staff_id, v_name, p_site_id, 'visit_refunded', v_visit.patient_id, p_visit_id, v_reason,
          jsonb_build_object('stamps_removed', v_remove, 'thank_you_voucher', v_thank_you, 'visit_site_id', v_visit.site_id,
                             'visit_date', v_visit.uk_date, 'total_pence', v_visit.total_pence) || v_result);

  return jsonb_build_object('stamps_removed', v_remove, 'stamps_total', v_total - v_remove,
                            'on_card', (v_total - v_remove) % 10, 'thank_you_voucher', v_thank_you) || v_result;
end;
$$;

