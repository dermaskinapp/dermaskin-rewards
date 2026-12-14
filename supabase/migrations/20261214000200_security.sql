-- Dermaskin Rewards: row-level security
--
-- Model
--   * Browsers (roles anon / authenticated) may only SELECT, and only rows
--     they are entitled to. They can never insert, update or delete.
--   * All writes and all stamp/discount maths run in server code using the
--     service role, which Supabase lets bypass RLS.
--   * Patients see only their own rows. Active staff can read patient data
--     for lookups. Only the manager can read the audit log.
--   * app_settings (manager code hash) has no policies: unreadable from any
--     browser session.

-- ---------------------------------------------------------------------------
-- Role helpers. SECURITY DEFINER so policies can check the staff table
-- without the caller needing read access to it; kept in the private schema,
-- which the Supabase API does not expose.
-- ---------------------------------------------------------------------------
create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s where s.id = auth.uid() and s.active
  );
$$;

create function private.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff s
     where s.id = auth.uid() and s.active and s.role = 'manager'
  );
$$;

create function private.my_patient_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.patients p where p.user_id = auth.uid();
$$;

grant usage on schema private to anon, authenticated, service_role;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_staff(), private.is_manager(), private.my_patient_id()
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Browsers can read (subject to policies) but never write.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on all tables in schema public to authenticated;
grant select on public.sites to anon;
revoke select on public.app_settings from authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Tables created by later migrations must opt in explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.sites                    enable row level security;
alter table public.staff                    enable row level security;
alter table public.patients                 enable row level security;
alter table public.marketing_consent_events enable row level security;
alter table public.visits                   enable row level security;
alter table public.stamp_entries            enable row level security;
alter table public.rewards                  enable row level security;
alter table public.offer_templates          enable row level security;
alter table public.offer_batches            enable row level security;
alter table public.patient_offers           enable row level security;
alter table public.referrals                enable row level security;
alter table public.vouchers                 enable row level security;
alter table public.visit_redemptions        enable row level security;
alter table public.app_settings             enable row level security;
alter table public.audit_log                enable row level security;

-- ---------------------------------------------------------------------------
-- Read policies
-- ---------------------------------------------------------------------------

-- Sites: contact details are public; inactive sites visible to staff only.
create policy "Anyone can read active sites" on public.sites
  for select to anon, authenticated
  using (active or (select private.is_staff()));

create policy "Staff can read staff" on public.staff
  for select to authenticated
  using ((select private.is_staff()));

create policy "Patient reads own record; staff read all" on public.patients
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

create policy "Own consent history; staff read all" on public.marketing_consent_events
  for select to authenticated
  using (patient_id = (select private.my_patient_id()) or (select private.is_staff()));

create policy "Own visits; staff read all" on public.visits
  for select to authenticated
  using (patient_id = (select private.my_patient_id()) or (select private.is_staff()));

create policy "Own stamp history; staff read all" on public.stamp_entries
  for select to authenticated
  using (patient_id = (select private.my_patient_id()) or (select private.is_staff()));

create policy "Own rewards; staff read all" on public.rewards
  for select to authenticated
  using (patient_id = (select private.my_patient_id()) or (select private.is_staff()));

create policy "Own offers; staff read all" on public.patient_offers
  for select to authenticated
  using (patient_id = (select private.my_patient_id()) or (select private.is_staff()));

create policy "Own vouchers; staff read all" on public.vouchers
  for select to authenticated
  using (patient_id = (select private.my_patient_id()) or (select private.is_staff()));

-- A referrer sees that a referral exists (for counts), not the friend's details.
create policy "Referrals I made or came through; staff read all" on public.referrals
  for select to authenticated
  using (
    referrer_id = (select private.my_patient_id())
    or referred_id = (select private.my_patient_id())
    or (select private.is_staff())
  );

create policy "Redemptions on my visits; staff read all" on public.visit_redemptions
  for select to authenticated
  using (
    (select private.is_staff())
    or exists (
      select 1 from public.visits v
       where v.id = visit_id and v.patient_id = (select private.my_patient_id())
    )
  );

create policy "Staff read offer templates" on public.offer_templates
  for select to authenticated
  using ((select private.is_staff()));

create policy "Staff read offer batches" on public.offer_batches
  for select to authenticated
  using ((select private.is_staff()));

create policy "Manager reads audit log" on public.audit_log
  for select to authenticated
  using ((select private.is_manager()));

-- app_settings: intentionally no policies.

-- ---------------------------------------------------------------------------
-- Manager code: hashed with bcrypt; only the server can set or check it.
-- ---------------------------------------------------------------------------
create function public.set_manager_code(new_code text, changed_by uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new_code !~ '^[0-9]{6,10}$' then
    raise exception 'Manager code must be 6 to 10 digits';
  end if;
  update public.app_settings
     set manager_code_hash = extensions.crypt(new_code, extensions.gen_salt('bf', 10)),
         manager_code_updated_at = now(),
         manager_code_updated_by = changed_by
   where id;
end;
$$;

create function public.check_manager_code(code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.manager_code_hash is not null
            and s.manager_code_hash = extensions.crypt(code, s.manager_code_hash)
       from public.app_settings s where s.id),
    false
  );
$$;

revoke all on function public.set_manager_code(text, uuid) from public, anon, authenticated;
revoke all on function public.check_manager_code(text) from public, anon, authenticated;
grant execute on function public.set_manager_code(text, uuid) to service_role;
grant execute on function public.check_manager_code(text) to service_role;
