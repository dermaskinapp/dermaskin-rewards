-- Step 8: manager adds/removes staff and sites; patient account deletion;
-- 3-year retention (BUILD_BRIEF sections 3 "Data and privacy" and 4).

create function private.manager_name(p_staff_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_name text;
begin
  select display_name into v_name from public.staff where id = p_staff_id and active and role = 'manager';
  if not found then raise exception 'manager_only'; end if;
  return v_name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff logins. A row is an allow-list entry: the person signs in with an
-- emailed code and is linked on first sign-in (see link_staff_login).
-- ---------------------------------------------------------------------------
create function public.save_staff(
  p_manager_id uuid, p_staff_id uuid, p_display_name text, p_email text,
  p_role public.staff_role, p_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_by text := private.manager_name(p_manager_id);
  v_name text := btrim(coalesce(p_display_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_old public.staff%rowtype;
  v_id uuid;
begin
  if length(v_name) not between 2 and 40 then raise exception 'invalid_name'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  if exists (select 1 from public.patients where lower(email) = v_email) then raise exception 'email_is_patient'; end if;
  if exists (select 1 from public.staff where lower(email) = v_email and id is distinct from p_staff_id) then
    raise exception 'email_taken';
  end if;

  if p_staff_id is null then
    insert into public.staff (display_name, email, role, active)
    values (v_name, v_email, p_role, coalesce(p_active, true))
    returning id into v_id;
    insert into public.audit_log (staff_id, staff_name, action, details)
    values (p_manager_id, v_by, 'staff_added',
            jsonb_build_object('staff_id', v_id, 'name', v_name, 'email', v_email, 'role', p_role));
    return v_id;
  end if;

  select * into v_old from public.staff where id = p_staff_id for update;
  if not found then raise exception 'staff_not_found'; end if;
  -- Never leave the clinic without an active manager, and don't lock yourself out.
  if v_old.role = 'manager' and v_old.active and (p_role <> 'manager' or not p_active)
     and (select count(*) from public.staff where role = 'manager' and active) <= 1 then
    raise exception 'last_manager';
  end if;
  if p_staff_id = p_manager_id and (not p_active or p_role <> 'manager') then raise exception 'not_yourself'; end if;

  update public.staff
     set display_name = v_name, email = v_email, role = p_role, active = p_active,
         -- A new email address means a different person: link afresh.
         user_id = case when lower(v_old.email) = v_email then user_id end
   where id = p_staff_id;

  insert into public.audit_log (staff_id, staff_name, action, details)
  values (p_manager_id, v_by, case when v_old.active and not p_active then 'staff_removed' else 'staff_changed' end,
          jsonb_build_object('staff_id', p_staff_id,
            'before', jsonb_build_object('name', v_old.display_name, 'email', v_old.email, 'role', v_old.role, 'active', v_old.active),
            'after', jsonb_build_object('name', v_name, 'email', v_email, 'role', p_role, 'active', p_active)));
  return p_staff_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sites (Cardiff and Bristol are added here later, with their own numbers)
-- ---------------------------------------------------------------------------
create function public.save_site(
  p_manager_id uuid, p_site_id uuid, p_name text, p_slug text,
  p_whatsapp text, p_phone text, p_email text, p_emergency text,
  p_instagram_handle text, p_instagram_url text, p_facebook_url text,
  p_active boolean, p_sort_order int
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_by text := private.manager_name(p_manager_id);
  v_old public.sites%rowtype;
  v_id uuid;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_after jsonb;
begin
  if length(btrim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'invalid_name'; end if;
  if v_slug !~ '^[a-z0-9-]{2,30}$' then raise exception 'invalid_slug'; end if;
  if exists (select 1 from public.sites where slug = v_slug and id is distinct from p_site_id) then
    raise exception 'slug_taken';
  end if;
  if coalesce(p_instagram_url, '') !~ '^(https://.*)?$' or coalesce(p_facebook_url, '') !~ '^(https://.*)?$' then
    raise exception 'invalid_url';
  end if;

  v_after := jsonb_build_object('name', btrim(p_name), 'slug', v_slug, 'whatsapp', nullif(btrim(p_whatsapp), ''),
    'phone', nullif(btrim(p_phone), ''), 'email', nullif(btrim(p_email), ''),
    'emergency', nullif(btrim(p_emergency), ''), 'active', p_active);

  if p_site_id is null then
    insert into public.sites (name, slug, whatsapp_number, phone_number, email, emergency_number,
                              instagram_handle, instagram_url, facebook_url, active, sort_order)
    values (btrim(p_name), v_slug, nullif(btrim(p_whatsapp), ''), nullif(btrim(p_phone), ''),
            nullif(btrim(p_email), ''), nullif(btrim(p_emergency), ''), nullif(btrim(p_instagram_handle), ''),
            nullif(btrim(p_instagram_url), ''), nullif(btrim(p_facebook_url), ''), coalesce(p_active, true),
            coalesce(p_sort_order, (select coalesce(max(sort_order), 0) + 1 from public.sites)))
    returning id into v_id;
    insert into public.audit_log (staff_id, staff_name, site_id, action, details)
    values (p_manager_id, v_by, v_id, 'site_added', v_after);
    return v_id;
  end if;

  select * into v_old from public.sites where id = p_site_id for update;
  if not found then raise exception 'site_not_found'; end if;
  if v_old.active and not p_active and (select count(*) from public.sites where active) <= 1 then
    raise exception 'last_site';
  end if;

  update public.sites
     set name = btrim(p_name), slug = v_slug, whatsapp_number = nullif(btrim(p_whatsapp), ''),
         phone_number = nullif(btrim(p_phone), ''), email = nullif(btrim(p_email), ''),
         emergency_number = nullif(btrim(p_emergency), ''), instagram_handle = nullif(btrim(p_instagram_handle), ''),
         instagram_url = nullif(btrim(p_instagram_url), ''), facebook_url = nullif(btrim(p_facebook_url), ''),
         active = p_active, sort_order = coalesce(p_sort_order, sort_order)
   where id = p_site_id;

  insert into public.audit_log (staff_id, staff_name, site_id, action, details)
  values (p_manager_id, v_by, p_site_id, 'site_changed',
          jsonb_build_object('before', jsonb_build_object('name', v_old.name, 'slug', v_old.slug,
            'whatsapp', v_old.whatsapp_number, 'phone', v_old.phone_number, 'email', v_old.email,
            'emergency', v_old.emergency_number, 'active', v_old.active), 'after', v_after));
  return p_site_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Delete a patient's account and everything about them (visits, stamps,
-- rewards, offers, vouchers, referrals, consent history). The audit log keeps
-- only IDs, so it stays but no longer points to a person. Returns the Auth
-- user id for the app to remove the sign-in too.
-- ---------------------------------------------------------------------------
create function public.delete_patient_account(p_patient_id uuid, p_source text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_patient public.patients%rowtype;
begin
  if p_source not in ('patient', 'retention') then raise exception 'invalid_source'; end if;
  select * into v_patient from public.patients where id = p_patient_id for update;
  if not found then raise exception 'patient_not_found'; end if;

  insert into public.audit_log (action, patient_id, details)
  values ('account_deleted', p_patient_id,
          jsonb_build_object('source', p_source, 'stamps_total', v_patient.stamps_total,
                             'joined', v_patient.created_at::date, 'last_visit', v_patient.last_visit_at::date));

  delete from public.patients where id = p_patient_id;
  return v_patient.user_id;
end;
$$;

-- Accounts with no visit and no sign-in for 3 years (BUILD_BRIEF: retention).
create function public.retention_candidates(p_limit int default 200)
returns table (patient_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select id
    from public.patients
   where greatest(created_at, last_visit_at, last_sign_in_at) < now() - interval '3 years'
   order by greatest(created_at, last_visit_at, last_sign_in_at)
   limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

revoke all on function private.manager_name(uuid) from public, anon, authenticated;
revoke all on function public.save_staff(uuid, uuid, text, text, public.staff_role, boolean) from public, anon, authenticated;
revoke all on function public.save_site(uuid, uuid, text, text, text, text, text, text, text, text, text, boolean, int)
  from public, anon, authenticated;
revoke all on function public.delete_patient_account(uuid, text) from public, anon, authenticated;
revoke all on function public.retention_candidates(int) from public, anon, authenticated;
grant execute on function public.save_staff(uuid, uuid, text, text, public.staff_role, boolean) to service_role;
grant execute on function public.save_site(uuid, uuid, text, text, text, text, text, text, text, text, text, boolean, int)
  to service_role;
grant execute on function public.delete_patient_account(uuid, text) to service_role;
grant execute on function public.retention_candidates(int) to service_role;
