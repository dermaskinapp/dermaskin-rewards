-- Step 5: offers (BUILD_BRIEF section 3, "Offers").
--
-- The app builds each list; a member of staff reviews it, can untick people,
-- and approves. Nothing is ever sent automatically. Only patients who ticked
-- the marketing opt-in can receive offers. The patient activates the offer in
-- the app within the activation window, then has the use window to use it.
-- Who qualifies is decided here, so the send re-checks every patient and the
-- browser cannot add anyone who is not on the list.

-- ---------------------------------------------------------------------------
-- Wording guard: offers must never name or imply Botox or any
-- prescription-only medicine (CAP Code rule 12.12). Mirrors src/lib/offers.ts.
-- ---------------------------------------------------------------------------
create function private.offer_wording_ok(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_text, '') !~* (
    '\m(botox\w*|botulinum|toxins?|tox|anti-?wrinkles?|wrinkle[- ]?(injections?|relax\w*)|'
    || 'dysport|azzalure|bocouture|xeomin|letybo|relfydess|alluzience|prescriptions?|poms?|'
    || 'prescription-only|jabs?|injectables?)\M'
  );
$$;

-- ---------------------------------------------------------------------------
-- Who qualifies for each offer right now.
--   birthday: birthday in the current UK month, no birthday treat yet this year
--   seasonal: everyone, unless they already hold a live seasonal offer
--   winback:  last visit 6+ months ago, no "we miss you" offer in 6 months
-- p_opted_in = false gives the people who would qualify but opted out.
-- ---------------------------------------------------------------------------
create function private.offer_audience(p_key public.offer_template_key, p_opted_in boolean)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
    from public.patients p
   where p.marketing_opt_in = p_opted_in
     and p.deletion_requested_at is null
     and case p_key
       when 'birthday' then
         extract(month from p.date_of_birth) = extract(month from (now() at time zone 'Europe/London'))
         and not exists (
           select 1 from public.patient_offers o
            where o.patient_id = p.id and o.template_key = 'birthday'
              and o.period_key = to_char(now() at time zone 'Europe/London', 'YYYY'))
       when 'seasonal' then
         not exists (
           select 1 from public.patient_offers o
            where o.patient_id = p.id and o.template_key = 'seasonal'
              and o.used_at is null and o.withdrawn_at is null
              and ((o.activated_at is null and o.activate_by > now())
                   or (o.activated_at is not null and o.use_by > now())))
       when 'winback' then
         p.last_visit_at < now() - interval '6 months'
         and not exists (
           select 1 from public.patient_offers o
            where o.patient_id = p.id and o.template_key = 'winback'
              and o.sent_at > now() - interval '6 months')
     end;
$$;

-- The list shown to staff before approving.
create function public.offer_candidates(p_key public.offer_template_key)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'patients', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'full_name', p.full_name, 'mobile', p.mobile,
               'date_of_birth', p.date_of_birth, 'last_visit_at', p.last_visit_at)
             order by p.full_name)
        from public.patients p
       where p.id in (select private.offer_audience(p_key, true))), '[]'::jsonb),
    'opted_out_count', (select count(*) from private.offer_audience(p_key, false))
  );
$$;

-- ---------------------------------------------------------------------------
-- Approve and send
-- ---------------------------------------------------------------------------
create function public.send_offer_batch(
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
  -- The manager picks when the seasonal offer goes out.
  if p_key = 'seasonal' and v_staff.role <> 'manager' then raise exception 'manager_only'; end if;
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

-- ---------------------------------------------------------------------------
-- Offer settings (manager only)
-- ---------------------------------------------------------------------------
create function public.update_offer_template(
  p_key public.offer_template_key, p_staff_id uuid, p_name text, p_message text,
  p_value_pence int, p_activate_days int, p_use_days int
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff public.staff%rowtype;
  v_old public.offer_templates%rowtype;
begin
  select * into v_staff from public.staff where id = p_staff_id and active and role = 'manager';
  if not found then raise exception 'manager_only'; end if;
  if length(btrim(coalesce(p_name, ''))) not between 3 and 60 then raise exception 'invalid_name'; end if;
  if length(btrim(coalesce(p_message, ''))) not between 10 and 300 then raise exception 'invalid_message'; end if;
  if p_value_pence is null or p_value_pence not between 100 and 50000 then raise exception 'invalid_value'; end if;
  if p_activate_days is null or p_activate_days not between 1 and 365
     or p_use_days is null or p_use_days not between 1 and 365 then
    raise exception 'invalid_days';
  end if;
  if not private.offer_wording_ok(p_name) or not private.offer_wording_ok(p_message) then
    raise exception 'wording_not_allowed';
  end if;

  select * into v_old from public.offer_templates where key = p_key for update;
  if not found then raise exception 'template_not_found'; end if;

  update public.offer_templates
     set name = btrim(p_name), patient_message = btrim(p_message), value_pence = p_value_pence,
         activate_days = p_activate_days, use_days = p_use_days, updated_by = p_staff_id, updated_at = now()
   where key = p_key;

  insert into public.audit_log (staff_id, staff_name, action, details)
  values (p_staff_id, v_staff.display_name, 'offer_template_changed',
          jsonb_build_object('template', p_key,
            'before', jsonb_build_object('name', v_old.name, 'message', v_old.patient_message,
                                         'value_pence', v_old.value_pence, 'activate_days', v_old.activate_days,
                                         'use_days', v_old.use_days),
            'after', jsonb_build_object('name', btrim(p_name), 'message', btrim(p_message),
                                        'value_pence', p_value_pence, 'activate_days', p_activate_days,
                                        'use_days', p_use_days)));
end;
$$;

-- ---------------------------------------------------------------------------
-- Patient activates an offer (the app passes the signed-in patient's id)
-- ---------------------------------------------------------------------------
create function public.activate_offer(p_patient_id uuid, p_offer_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.patient_offers%rowtype;
  v_use_by timestamptz;
begin
  select * into v_offer from public.patient_offers
   where id = p_offer_id and patient_id = p_patient_id for update;
  if not found or v_offer.withdrawn_at is not null then raise exception 'offer_not_found'; end if;
  if v_offer.activated_at is not null then raise exception 'already_activated'; end if;
  if v_offer.activate_by <= now() then raise exception 'offer_lapsed'; end if;

  v_use_by := now() + make_interval(days => v_offer.use_days);
  update public.patient_offers set activated_at = now(), use_by = v_use_by where id = p_offer_id;
  return v_use_by;
end;
$$;

revoke all on function private.offer_wording_ok(text) from public, anon, authenticated;
revoke all on function private.offer_audience(public.offer_template_key, boolean) from public, anon, authenticated;
revoke all on function public.offer_candidates(public.offer_template_key) from public, anon, authenticated;
revoke all on function public.send_offer_batch(public.offer_template_key, uuid, uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.update_offer_template(public.offer_template_key, uuid, text, text, int, int, int)
  from public, anon, authenticated;
revoke all on function public.activate_offer(uuid, uuid) from public, anon, authenticated;
grant execute on function public.offer_candidates(public.offer_template_key) to service_role;
grant execute on function public.send_offer_batch(public.offer_template_key, uuid, uuid, uuid[]) to service_role;
grant execute on function public.update_offer_template(public.offer_template_key, uuid, text, text, int, int, int)
  to service_role;
grant execute on function public.activate_offer(uuid, uuid) to service_role;
