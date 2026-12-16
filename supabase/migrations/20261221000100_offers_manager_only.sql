-- Offers: only the manager can send them (birthday, seasonal and we-miss-you).
-- Before this, reception could send the birthday and we-miss-you lists.
-- Safe to run more than once. It changes no data.

create or replace function public.send_offer_batch(
  p_key public.offer_template_key, p_staff_id uuid, p_site_id uuid, p_patient_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff public.staff%rowtype;
  v_tpl public.offer_templates%rowtype;
  v_batch uuid;
  v_period text;
  v_sent int;
  v_asked int := cardinality(array(select distinct x from unnest(coalesce(p_patient_ids, '{}')) x));
begin
  select * into v_staff from public.staff where id = p_staff_id and active;
  if not found then raise exception 'staff_not_allowed'; end if;
  -- Only the manager sends offers, of every kind (owner's decision, 2026-12-16).
  if v_staff.role <> 'manager' then raise exception 'manager_only'; end if;
  perform 1 from public.sites where id = p_site_id and active;
  if not found then raise exception 'site_not_found'; end if;
  if v_asked = 0 then raise exception 'nobody_selected'; end if;

  -- One send at a time per offer, so the same list can't go out twice.
  perform pg_advisory_xact_lock(hashtext('send_offer_batch:' || p_key::text));

  select * into v_tpl from public.offer_templates where key = p_key;
  if not found then raise exception 'template_not_found'; end if;
  if not private.offer_wording_ok(v_tpl.name) or not private.offer_wording_ok(v_tpl.patient_message) then
    raise exception 'wording_not_allowed';
  end if;

  v_period := case when p_key = 'birthday' then to_char(now() at time zone 'Europe/London', 'YYYY') end;

  insert into public.offer_batches
    (template_key, name, patient_message, value_pence, activate_days, use_days, period_key,
     approved_by, approved_at, site_id)
  values
    (p_key, v_tpl.name, v_tpl.patient_message, v_tpl.value_pence, v_tpl.activate_days, v_tpl.use_days, v_period,
     p_staff_id, now(), p_site_id)
  returning id into v_batch;

  -- Only people who still qualify (opted in, not already sent) get it.
  insert into public.patient_offers
    (patient_id, batch_id, template_key, period_key, name, patient_message, value_pence, sent_at, activate_by, use_days)
  select p, v_batch, p_key, v_period, v_tpl.name, v_tpl.patient_message, v_tpl.value_pence,
         now(), now() + make_interval(days => v_tpl.activate_days), v_tpl.use_days
    from (select distinct x as p from unnest(p_patient_ids) x) chosen
   where p in (select private.offer_audience(p_key, true));
  get diagnostics v_sent = row_count;

  update public.offer_batches set recipient_count = v_sent where id = v_batch;

  insert into public.audit_log (staff_id, staff_name, site_id, action, details)
  values (p_staff_id, v_staff.display_name, p_site_id, 'offers_sent',
          jsonb_build_object('batch_id', v_batch, 'template', p_key, 'name', v_tpl.name,
                             'value_pence', v_tpl.value_pence, 'sent', v_sent, 'skipped', v_asked - v_sent));

  return jsonb_build_object('batch_id', v_batch, 'sent', v_sent, 'skipped', v_asked - v_sent);
end;
$$;
