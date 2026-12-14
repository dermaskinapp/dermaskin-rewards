-- Dermaskin Rewards: core schema
--
-- Conventions
--   * Money is stored as integer pence (5000 = £50.00). Never floats.
--   * "UK date" columns hold the Europe/London calendar date, used for the
--     6-stamps-per-day cap.
--   * Clinical information (treatments, notes, prescriptions) and payment card
--     details are deliberately NOT stored anywhere.
--   * Every table has row-level security (see the policies migration). Browsers
--     can only read; all writes go through server code.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('receptionist', 'manager');
create type public.stamp_entry_kind as enum ('visit', 'removal', 'refund', 'paper_transfer');
create type public.voucher_kind as enum ('welcome', 'thank_you');
create type public.redemption_item as enum ('reward', 'offer', 'voucher');
create type public.offer_template_key as enum ('birthday', 'seasonal', 'winback');
create type public.consent_source as enum ('signup', 'patient', 'staff');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Short human-friendly code with no look-alike characters (no 0/O, 1/I/L).
create function private.generate_code(len int)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(len);
  result text := '';
begin
  for i in 0 .. len - 1 loop
    result := result || substr(alphabet, 1 + (get_byte(bytes, i) % length(alphabet)), 1);
  end loop;
  return result;
end;
$$;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sites (data, not code: Cardiff and Bristol are added as rows later)
-- ---------------------------------------------------------------------------
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  whatsapp_number text,
  phone_number text,
  email text,
  emergency_number text,
  instagram_handle text,
  instagram_url text,
  facebook_url text,
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Staff (one row per staff login; linked to a Supabase Auth user)
-- ---------------------------------------------------------------------------
create table public.staff (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  email text not null,
  role public.staff_role not null default 'receptionist',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index staff_email_key on public.staff (lower(email));

-- ---------------------------------------------------------------------------
-- Patients
-- ---------------------------------------------------------------------------
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  mobile text not null check (mobile ~ '^\+?[0-9 ]{10,16}$'),
  email text not null check (position('@' in email) > 1),
  date_of_birth date not null check (date_of_birth > date '1900-01-01'),
  member_code text not null unique default private.generate_code(8),
  referral_code text not null unique default private.generate_code(7),
  referred_by uuid references public.patients (id) on delete set null,
  marketing_opt_in boolean not null default false,
  marketing_opt_in_changed_at timestamptz,
  -- Net lifetime stamps (all cards). Maintained by a trigger on stamp_entries.
  -- Current card = stamps_total % 10; completed cards = stamps_total / 10.
  stamps_total int not null default 0 check (stamps_total >= 0),
  last_visit_at timestamptz,
  last_sign_in_at timestamptz,
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (referred_by is null or referred_by <> id)
);
create unique index patients_email_key on public.patients (lower(email));
create index patients_mobile_idx on public.patients (regexp_replace(mobile, '[^0-9]', '', 'g'));
create index patients_name_idx on public.patients (lower(full_name) text_pattern_ops);
create index patients_dob_month_idx on public.patients (extract(month from date_of_birth));
create index patients_last_visit_idx on public.patients (last_visit_at);

create trigger patients_set_updated_at
  before update on public.patients
  for each row execute function private.set_updated_at();

-- Every change to marketing consent is recorded with a timestamp.
create table public.marketing_consent_events (
  id bigint generated always as identity primary key,
  patient_id uuid not null references public.patients (id) on delete cascade,
  opted_in boolean not null,
  source public.consent_source not null,
  created_at timestamptz not null default now()
);
create index on public.marketing_consent_events (patient_id, created_at desc);

create function private.log_marketing_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  src public.consent_source := coalesce(
    nullif(current_setting('app.consent_source', true), '')::public.consent_source,
    case when tg_op = 'INSERT' then 'signup' else 'patient' end::public.consent_source
  );
begin
  if tg_op = 'INSERT' or new.marketing_opt_in is distinct from old.marketing_opt_in then
    insert into public.marketing_consent_events (patient_id, opted_in, source)
    values (new.id, new.marketing_opt_in, src);
  end if;
  return null;
end;
$$;

create function private.stamp_consent_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.marketing_opt_in is distinct from old.marketing_opt_in then
    new.marketing_opt_in_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger patients_consent_time
  before insert or update of marketing_opt_in on public.patients
  for each row execute function private.stamp_consent_time();

create trigger patients_consent_log
  after insert or update of marketing_opt_in on public.patients
  for each row execute function private.log_marketing_consent();

-- ---------------------------------------------------------------------------
-- Visits (one per bill entered at reception; recorded even with 0 stamps)
-- ---------------------------------------------------------------------------
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  site_id uuid not null references public.sites (id),
  staff_id uuid references public.staff (id) on delete set null,
  visited_at timestamptz not null default now(),
  uk_date date not null,
  total_pence int not null check (total_pence between 0 and 10000000),
  discount_pence int not null default 0 check (discount_pence >= 0),
  paid_pence int not null check (paid_pence >= 0),
  stamps int not null check (stamps between 0 and 6),
  manager_code_used boolean not null default false,
  confirmed_new_patient boolean not null default false,
  refunded_at timestamptz,
  refunded_by uuid references public.staff (id) on delete set null,
  refund_reason text,
  created_at timestamptz not null default now(),
  check (paid_pence = greatest(total_pence - discount_pence, 0)),
  check (refunded_at is null or length(btrim(coalesce(refund_reason, ''))) > 0)
);
create index visits_patient_day_idx on public.visits (patient_id, uk_date);
create index visits_site_time_idx on public.visits (site_id, visited_at desc);

-- ---------------------------------------------------------------------------
-- Stamp ledger: every stamp added or taken away, with who/where/why.
-- patients.stamps_total is the running sum of this table.
-- ---------------------------------------------------------------------------
create table public.stamp_entries (
  id bigint generated always as identity primary key,
  patient_id uuid not null references public.patients (id) on delete cascade,
  -- No cascade: a visit is never deleted on its own (refunds add ledger rows).
  visit_id uuid references public.visits (id),
  kind public.stamp_entry_kind not null,
  stamps int not null,
  uk_date date not null,
  site_id uuid references public.sites (id),
  staff_id uuid references public.staff (id) on delete set null,
  reason text,
  manager_code_used boolean not null default false,
  created_at timestamptz not null default now(),
  check (
    (kind = 'visit' and stamps between 0 and 6)
    or (kind = 'paper_transfer' and stamps > 0)
    or (kind in ('removal', 'refund') and stamps < 0)
  ),
  check (kind = 'visit' or length(btrim(coalesce(reason, ''))) > 0),
  check (kind <> 'visit' or visit_id is not null)
);
create index stamp_entries_patient_idx on public.stamp_entries (patient_id, created_at desc);
create index stamp_entries_patient_day_idx on public.stamp_entries (patient_id, uk_date);

create function private.apply_stamp_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.patients
     set stamps_total = stamps_total + new.stamps
   where id = new.patient_id;
  return null;
end;
$$;

create trigger stamp_entries_apply
  after insert on public.stamp_entries
  for each row execute function private.apply_stamp_entry();

-- The ledger is append-only: corrections are new rows, never edits.
create function private.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is append-only', tg_table_name;
end;
$$;

create trigger stamp_entries_append_only
  before update on public.stamp_entries
  for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------------
-- £50 card rewards (one per completed card; 6-month expiry)
-- ---------------------------------------------------------------------------
create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  card_number int not null check (card_number >= 1),
  value_pence int not null default 5000 check (value_pence > 0),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  issued_visit_id uuid references public.visits (id) on delete set null,
  used_at timestamptz,
  used_visit_id uuid references public.visits (id) on delete set null,
  withdrawn_at timestamptz,
  withdrawn_reason text,
  -- Set when stamps behind an already-used reward are later refunded.
  absorbed_at timestamptz,
  check (used_at is null or withdrawn_at is null),
  check (expires_at > issued_at)
);
-- A card earns its reward once. A withdrawn reward can be re-earned.
create unique index rewards_one_per_card on public.rewards (patient_id, card_number)
  where withdrawn_at is null;

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------
create table public.offer_templates (
  key public.offer_template_key primary key,
  name text not null,
  patient_message text not null,
  value_pence int not null check (value_pence between 100 and 50000),
  activate_days int not null default 14 check (activate_days between 1 and 365),
  use_days int not null default 28 check (use_days between 1 and 365),
  updated_by uuid references public.staff (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- One row per "Approve and send". Copies the template so later template edits
-- do not change offers already sent.
create table public.offer_batches (
  id uuid primary key default gen_random_uuid(),
  template_key public.offer_template_key not null references public.offer_templates (key),
  name text not null,
  patient_message text not null,
  value_pence int not null check (value_pence > 0),
  activate_days int not null,
  use_days int not null,
  period_key text,
  approved_by uuid references public.staff (id) on delete set null,
  approved_at timestamptz not null default now(),
  site_id uuid references public.sites (id),
  recipient_count int not null default 0
);

create table public.patient_offers (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  batch_id uuid not null references public.offer_batches (id) on delete cascade,
  template_key public.offer_template_key not null,
  -- e.g. '2027' for a birthday treat, so it is sent once per year.
  period_key text,
  name text not null,
  patient_message text not null,
  value_pence int not null check (value_pence > 0),
  sent_at timestamptz not null default now(),
  activate_by timestamptz not null,
  use_days int not null check (use_days > 0),
  activated_at timestamptz,
  use_by timestamptz,
  used_at timestamptz,
  used_visit_id uuid references public.visits (id) on delete set null,
  withdrawn_at timestamptz,
  unique (patient_id, batch_id),
  check ((activated_at is null) = (use_by is null)),
  check (used_at is null or activated_at is not null)
);
create unique index patient_offers_birthday_once_a_year
  on public.patient_offers (patient_id, period_key)
  where template_key = 'birthday';
create index patient_offers_patient_idx on public.patient_offers (patient_id, sent_at desc);

-- ---------------------------------------------------------------------------
-- Referrals and £20 vouchers
-- ---------------------------------------------------------------------------
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.patients (id) on delete cascade,
  referred_id uuid not null unique references public.patients (id) on delete cascade,
  created_at timestamptz not null default now(),
  confirmed_new_patient_at timestamptz,
  confirmed_by uuid references public.staff (id) on delete set null,
  check (referrer_id <> referred_id)
);
create index referrals_referrer_idx on public.referrals (referrer_id);

create table public.vouchers (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  kind public.voucher_kind not null,
  referral_id uuid references public.referrals (id) on delete set null,
  value_pence int not null default 2000 check (value_pence > 0),
  -- Only valid on a treatment of at least this much before discounts.
  min_total_pence int not null default 12000 check (min_total_pence >= 0),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_visit_id uuid references public.visits (id) on delete set null,
  withdrawn_at timestamptz,
  withdrawn_reason text,
  absorbed_at timestamptz,
  check (used_at is null or withdrawn_at is null),
  check (expires_at > issued_at)
);
create unique index vouchers_one_per_referral_kind on public.vouchers (referral_id, kind)
  where referral_id is not null and withdrawn_at is null;
create index vouchers_patient_idx on public.vouchers (patient_id);

-- What was taken off each bill (values copied at the time of the visit).
create table public.visit_redemptions (
  id bigint generated always as identity primary key,
  visit_id uuid not null references public.visits (id) on delete cascade,
  item_type public.redemption_item not null,
  reward_id uuid references public.rewards (id) on delete set null,
  offer_id uuid references public.patient_offers (id) on delete set null,
  voucher_id uuid references public.vouchers (id) on delete set null,
  value_pence int not null check (value_pence > 0),
  check (num_nonnulls(reward_id, offer_id, voucher_id) <= 1)
);
create index on public.visit_redemptions (visit_id);

-- ---------------------------------------------------------------------------
-- Settings (single row). The manager code is stored only as a bcrypt hash.
-- ---------------------------------------------------------------------------
create table public.app_settings (
  id boolean primary key default true check (id),
  manager_code_hash text,
  manager_code_updated_at timestamptz,
  manager_code_updated_by uuid references public.staff (id) on delete set null
);
insert into public.app_settings (id) values (true);

-- ---------------------------------------------------------------------------
-- Audit log (append-only). Holds IDs, not patient names, so it stays
-- pseudonymous after an account is deleted.
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- No foreign keys: the log must outlive staff, sites and patients.
  staff_id uuid,
  staff_name text,
  site_id uuid,
  action text not null,
  patient_id uuid,
  visit_id uuid,
  reason text,
  manager_code_used boolean not null default false,
  details jsonb not null default '{}'::jsonb
);
create index audit_log_time_idx on public.audit_log (created_at desc);
create index audit_log_staff_idx on public.audit_log (staff_id, created_at desc);
create index audit_log_site_idx on public.audit_log (site_id, created_at desc);

create trigger audit_log_append_only
  before update or delete on public.audit_log
  for each row execute function private.forbid_change();
