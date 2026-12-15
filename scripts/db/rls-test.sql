-- Row-level security tests. Run by scripts/db/test-db.sh against a local
-- database built from the shim + migrations + seed.
\set ON_ERROR_STOP on
create schema if not exists test;
grant usage on schema test to anon, authenticated, service_role;
create or replace function test.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  raise notice 'pass: %', label;
end $$;

-- Anonymous visitor -------------------------------------------------------
begin;
set local role anon;
select test.ok((select count(*) from public.sites) = 2, 'anon can read the 2 active sites');
do $$ begin
  perform 1 from public.patients;
  raise exception 'FAIL: anon read patients';
exception when insufficient_privilege then raise notice 'pass: anon cannot read patients'; end $$;
rollback;

-- Patient Alex --------------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000011"}';
select test.ok((select count(*) from public.patients) = 1, 'patient sees exactly one patient row');
select test.ok((select full_name from public.patients) = 'Alex Example', 'that row is their own');
select test.ok((select stamps_total from public.patients) = 4, 'stamps_total maintained from ledger (4)');
select test.ok((select count(*) from public.visits) = 1, 'patient sees own visit');
select test.ok((select count(*) from public.vouchers) = 0, 'patient cannot see friend''s voucher');
select test.ok((select count(*) from public.referrals) = 1, 'referrer sees their referral');
select test.ok((select count(*) from public.staff) = 0, 'patient cannot list staff');
select test.ok((select count(*) from public.offer_templates) = 0, 'patient cannot read offer templates');
select test.ok((select count(*) from public.audit_log) = 0, 'patient cannot read audit log');
select test.ok((select count(*) from public.marketing_consent_events) = 1, 'own consent history visible');
do $$ begin
  perform 1 from public.app_settings;
  raise exception 'FAIL: patient read app_settings';
exception when insufficient_privilege then raise notice 'pass: patient cannot read app_settings'; end $$;
do $$ begin
  update public.patients set stamps_total = 99;
  raise exception 'FAIL: patient updated stamps';
exception when insufficient_privilege then raise notice 'pass: patient cannot change own stamps'; end $$;
do $$ begin
  insert into public.stamp_entries (patient_id, kind, stamps, uk_date, reason)
  values ('10000000-0000-4000-a000-000000000011', 'paper_transfer', 5, current_date, 'x');
  raise exception 'FAIL: patient added stamps';
exception when insufficient_privilege then raise notice 'pass: patient cannot add stamps'; end $$;
do $$ begin
  perform public.check_manager_code('123456');
  raise exception 'FAIL: patient could test manager code';
exception when insufficient_privilege then raise notice 'pass: patient cannot test the manager code'; end $$;
rollback;

-- Patient Jo (referred friend) ---------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000013"}';
select test.ok((select count(*) from public.vouchers where kind = 'welcome') = 1, 'friend sees £20 welcome voucher');
select test.ok((select count(*) from public.visits) = 0, 'friend cannot see referrer''s visits');
rollback;

-- Signed-in user with no patient or staff record ----------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"99999999-0000-4000-a000-000000000000"}';
select test.ok((select count(*) from public.patients) = 0, 'stranger sees no patients');
rollback;

-- Receptionist ---------------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000002"}';
select test.ok((select count(*) from public.patients) = 3, 'staff can look up all patients');
select test.ok((select count(*) from public.offer_templates) = 3, 'staff can read offer templates');
select test.ok((select count(*) from public.audit_log) = 0, 'receptionist cannot read audit log');
do $$ begin
  update public.offer_templates set value_pence = 1;
  raise exception 'FAIL: receptionist edited template from browser';
exception when insufficient_privilege then raise notice 'pass: staff cannot write directly from browser'; end $$;
rollback;

-- Deactivated staff lose access ---------------------------------------------
begin;
update public.staff set active = false where id = '00000000-0000-4000-a000-000000000002';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000002"}';
select test.ok((select count(*) from public.patients) = 0, 'deactivated staff see no patients');
rollback;

-- Manager -------------------------------------------------------------------
begin;
insert into public.audit_log (action) values ('test');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000001"}';
select test.ok((select count(*) from public.audit_log) = 1, 'manager can read audit log');
rollback;

-- Server (service role) -----------------------------------------------------
begin;
set local role service_role;
select test.ok(public.check_manager_code('123456'), 'correct manager code accepted');
select test.ok(not public.check_manager_code('654321'), 'wrong manager code rejected');
select test.ok((select manager_code_hash not like '%123456%' from public.app_settings), 'manager code stored hashed');
do $$ begin
  perform public.set_manager_code('12ab', null);
  raise exception 'FAIL: weak code accepted';
exception when raise_exception then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'pass: manager code must be 6-10 digits';
end $$;
rollback;

-- Data integrity ------------------------------------------------------------
begin;
set local role service_role;
do $$ begin
  insert into public.stamp_entries (patient_id, kind, stamps, uk_date, reason)
  values ('10000000-0000-4000-a000-000000000012', 'removal', -1, current_date, 'mistake');
  raise exception 'FAIL: stamps went negative';
exception when check_violation then raise notice 'pass: stamp total can never go below 0'; end $$;
do $$ begin
  insert into public.stamp_entries (patient_id, kind, stamps, uk_date)
  values ('10000000-0000-4000-a000-000000000011', 'removal', -1, current_date);
  raise exception 'FAIL: correction without reason';
exception when check_violation then raise notice 'pass: corrections need a reason'; end $$;
do $$ begin
  update public.stamp_entries set stamps = 6;
  raise exception 'FAIL: ledger edited';
exception when raise_exception then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'pass: stamp ledger is append-only';
end $$;
do $$ begin
  insert into public.audit_log (action) values ('x');
  delete from public.audit_log;
  raise exception 'FAIL: audit deleted';
exception when raise_exception then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'pass: audit log is append-only';
end $$;
update public.patients set marketing_opt_in = false where id = '10000000-0000-4000-a000-000000000011';
select test.ok((select count(*) from public.marketing_consent_events
                 where patient_id = '10000000-0000-4000-a000-000000000011') = 2,
               'opt-in change recorded with timestamp');
insert into public.rewards (patient_id, card_number, expires_at)
values ('10000000-0000-4000-a000-000000000011', 1, now() + interval '6 months');
do $$ begin
  insert into public.rewards (patient_id, card_number, expires_at)
  values ('10000000-0000-4000-a000-000000000011', 1, now() + interval '6 months');
  raise exception 'FAIL: two rewards for one card';
exception when unique_violation then raise notice 'pass: one £50 reward per completed card'; end $$;
rollback;

-- Deleting a patient removes all their data ---------------------------------
begin;
delete from auth.users where id = '00000000-0000-4000-a000-000000000011';
select test.ok((select count(*) from public.patients where full_name = 'Alex Example') = 0, 'account deletion removes patient');
select test.ok((select count(*) from public.visits where patient_id = '10000000-0000-4000-a000-000000000011') = 0, 'and their visits');
select test.ok((select referred_by from public.patients where full_name = 'Jo Friend') is null, 'friend keeps their account');
rollback;

-- Patient sign-up ---------------------------------------------------------------
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000021', 'new.one@example.com'),
  ('00000000-0000-4000-a000-000000000022', 'new.two@example.com');
set local role service_role;
select test.ok(
  public.create_patient_from_signup('00000000-0000-4000-a000-000000000021', ' New One ', '07700 900021',
    'New.One@Example.com', '1992-05-01', true, 'alexref') is not null,
  'sign-up creates a patient');
select test.ok((select email from public.patients where user_id = '00000000-0000-4000-a000-000000000021') = 'new.one@example.com',
  'email stored in lower case, name trimmed');
select test.ok((select full_name from public.patients where user_id = '00000000-0000-4000-a000-000000000021') = 'New One',
  'name trimmed');
select test.ok((select p.referred_by = '10000000-0000-4000-a000-000000000011' from public.patients p
                 where user_id = '00000000-0000-4000-a000-000000000021'), 'referral code links the referrer (any case)');
select test.ok((select count(*) from public.vouchers v join public.patients p on p.id = v.patient_id
                 where p.user_id = '00000000-0000-4000-a000-000000000021' and v.kind = 'welcome'
                   and v.value_pence = 2000 and v.min_total_pence = 12000
                   and v.expires_at between now() + interval '89 days' and now() + interval '93 days') = 1,
  'friend gets one £20 welcome coupon, £120 minimum, 3-month expiry');
select test.ok((select source::text from public.marketing_consent_events e join public.patients p on p.id = e.patient_id
                 where p.user_id = '00000000-0000-4000-a000-000000000021') = 'signup', 'consent recorded as from sign-up');
select test.ok(
  public.create_patient_from_signup('00000000-0000-4000-a000-000000000021', 'Changed', '07700 900021',
    'new.one@example.com', '1992-05-01', false, null)
  = (select id from public.patients where user_id = '00000000-0000-4000-a000-000000000021'),
  'repeating sign-up returns the same patient');
select test.ok((select count(*) from public.patients where user_id = '00000000-0000-4000-a000-000000000021') = 1,
  'and does not create a duplicate');
select public.create_patient_from_signup('00000000-0000-4000-a000-000000000022', 'New Two', '07700 900022',
    'new.two@example.com', '1990-01-01', false, 'NOSUCHCODE');
select test.ok((select referred_by is null from public.patients where user_id = '00000000-0000-4000-a000-000000000022'),
  'unknown referral code is ignored');
select test.ok((select count(*) from public.vouchers v join public.patients p on p.id = v.patient_id
                 where p.user_id = '00000000-0000-4000-a000-000000000022') = 0, 'and gives no coupon');
do $$ begin
  perform public.create_patient_from_signup(gen_random_uuid(), 'X Y', '07700 900099',
    'NEW.TWO@example.com', '1990-01-01', false, null);
  raise exception 'FAIL: duplicate email';
exception when unique_violation then raise notice 'pass: one account per email';
          when foreign_key_violation then raise notice 'pass: one account per email (no auth user)'; end $$;
rollback;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000011"}';
do $$ begin
  perform public.create_patient_from_signup('00000000-0000-4000-a000-000000000011', 'A B', '07700 900001',
    'x@example.com', '1990-01-01', true, null);
  raise exception 'FAIL: browser called sign-up function';
exception when insufficient_privilege then raise notice 'pass: browsers cannot call the sign-up function'; end $$;
rollback;

-- =============================================================================
-- Step 3: visits. Worked examples from BUILD_BRIEF section 3.
-- Sam (…012) starts on 0 stamps; Alex (…011) has 4; Jo (…013) holds a welcome coupon.
-- =============================================================================
create or replace function test.visit(p_patient uuid, p_total int,
  p_rewards uuid[] default '{}', p_offers uuid[] default '{}', p_vouchers uuid[] default '{}',
  p_new boolean default false, p_treatment boolean default false, p_code text default null,
  p_site text default 'manchester')
returns jsonb language sql as $$
  select public.record_visit(p_patient, (select id from public.sites where slug = p_site),
    '00000000-0000-4000-a000-000000000002', p_total, p_rewards, p_offers, p_vouchers,
    p_new, p_treatment, p_code);
$$;
create or replace function test.raises(sql text, expected text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  if sqlerrm = expected then return true; end if;
  raise notice 'expected % but got %', expected, sqlerrm;
  return false;
end $$;
grant execute on all functions in schema test to service_role;

begin;
set local role service_role;
select test.ok((test.visit('10000000-0000-4000-a000-000000000012', 36000)->>'stamps_given')::int = 4,
  'example 1: £360, nothing redeemed -> 4 stamps');
rollback;

begin;
set local role service_role;
select test.ok((test.visit('10000000-0000-4000-a000-000000000012', 31000)->>'stamps_given')::int = 3,
  'example 2: £310 entered (deposit excluded) -> 3 stamps');
rollback;

begin;
set local role service_role;
insert into public.rewards (id, patient_id, card_number, expires_at) values
  ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000012', 1, now() + interval '6 months');
select test.ok((select (r->>'paid_pence')::int = 15000 and (r->>'stamps_given')::int = 1
                  from test.visit('10000000-0000-4000-a000-000000000012', 20000,
                       '{30000000-0000-4000-a000-000000000001}') r),
  'example 3: £200 + £50 reward -> £150 paid -> 1 stamp');
select test.ok((select used_at is not null from public.rewards where id = '30000000-0000-4000-a000-000000000001'),
  'reward marked used');
select test.ok(test.raises($q$select test.visit('10000000-0000-4000-a000-000000000012', 20000,
                  '{30000000-0000-4000-a000-000000000001}')$q$, 'reward_not_available'),
  'a used reward cannot be used again');
rollback;

begin;
set local role service_role;
insert into public.rewards (id, patient_id, card_number, expires_at) values
  ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000012', 1, now() + interval '6 months');
insert into public.offer_batches (id, template_key, name, patient_message, value_pence, activate_days, use_days)
values ('40000000-0000-4000-a000-000000000001', 'birthday', 'Birthday treat', 'x', 2500, 14, 28);
insert into public.patient_offers (id, patient_id, batch_id, template_key, period_key, name, patient_message,
  value_pence, activate_by, use_days, activated_at, use_by)
values ('50000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000012',
  '40000000-0000-4000-a000-000000000001', 'birthday', '2026', 'Birthday treat', 'x', 2500,
  now() + interval '14 days', 28, now(), now() + interval '28 days');
select test.ok((select (r->>'paid_pence')::int = 12500 and (r->>'stamps_given')::int = 1
                  from test.visit('10000000-0000-4000-a000-000000000012', 20000,
                       '{30000000-0000-4000-a000-000000000001}', '{50000000-0000-4000-a000-000000000001}') r),
  'example 4: £200 + £25 birthday offer + £50 reward -> £125 paid -> 1 stamp');
rollback;

begin;
set local role service_role;
select test.ok(test.raises($q$select test.visit('10000000-0000-4000-a000-000000000012', 52000)$q$, 'manager_code_required'),
  'example 5: £520 -> 6 stamps cannot be confirmed without the manager code');
select test.ok(test.raises($q$select test.visit('10000000-0000-4000-a000-000000000012', 52000, p_code => '999999')$q$, 'manager_code_required'),
  'example 5: wrong manager code is refused');
select test.ok((select (r->>'stamps_given')::int = 6 and (r->>'manager_code_used')::boolean
                  from test.visit('10000000-0000-4000-a000-000000000012', 52000, p_code => '123456') r),
  'example 5: with the manager code -> 6 stamps, code use recorded');
select test.ok((select manager_code_used from public.audit_log where action = 'visit_recorded'
                 order by id desc limit 1), 'manager code use is in the audit log');
rollback;

begin;
set local role service_role;
insert into public.stamp_entries (patient_id, kind, stamps, uk_date, reason)
values ('10000000-0000-4000-a000-000000000012', 'paper_transfer', 8, current_date - 1, 'test setup');
select test.ok((select (r->>'stamps_given')::int = 4 and (r->>'rewards_issued')::int = 1 and (r->>'on_card')::int = 2
                  from test.visit('10000000-0000-4000-a000-000000000012', 32000) r),
  'example 6: on 8 stamps, earns 4 -> card complete, £50 reward, 2 on new card');
select test.ok((select count(*) = 1 and min(value_pence) = 5000 and min(card_number) = 1
                       and min(expires_at)::date = (now() + interval '6 months')::date
                  from public.rewards where patient_id = '10000000-0000-4000-a000-000000000012'),
  'reward is £50, for card 1, expires 6 months after issue');
rollback;

begin;
set local role service_role;
select test.visit('10000000-0000-4000-a000-000000000012', 32000);
select test.ok((select (r->>'stamps_given')::int = 2 and (r->>'stamps_earned')::int = 5 and (r->>'capped')::boolean
                  from test.visit('10000000-0000-4000-a000-000000000012', 40000) r),
  'example 7: 4 stamps already today, spends £400 -> only 2 more (capped)');
select test.ok((select (r->>'stamps_given')::int = 0 from test.visit('10000000-0000-4000-a000-000000000012', 40000) r),
  'cap reached: further visits today give 0 stamps');
rollback;

begin;
set local role service_role;
select test.visit('10000000-0000-4000-a000-000000000012', 32000, p_site => 'manchester');
select test.ok((test.visit('10000000-0000-4000-a000-000000000012', 32000, p_site => 'chester')->>'stamps_given')::int = 2,
  'daily cap applies across all sites');
rollback;

begin;
set local role service_role;
select test.ok((select (r->>'stamps_given')::int = 0 from test.visit('10000000-0000-4000-a000-000000000012', 5000) r),
  'a £50 visit earns 0 stamps');
select test.ok((select count(*) = 1 from public.visits where patient_id = '10000000-0000-4000-a000-000000000012'),
  '... but the visit is still recorded');
select test.ok((select last_visit_at > now() - interval '1 minute' from public.patients
                 where id = '10000000-0000-4000-a000-000000000012'), '... and last visit is updated');
rollback;

begin;
set local role service_role;
insert into public.rewards (id, patient_id, card_number, expires_at) values
  ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000012', 1, now() + interval '6 months');
select test.ok((select (r->>'paid_pence')::int = 0 and (r->>'stamps_given')::int = 0
                  from test.visit('10000000-0000-4000-a000-000000000012', 4000, '{30000000-0000-4000-a000-000000000001}') r),
  'discounts larger than the bill floor at £0 paid');
rollback;

begin;
set local role service_role;
insert into public.rewards (id, patient_id, card_number, issued_at, expires_at) values
  ('30000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000012', 1,
   now() - interval '7 months', now() - interval '1 month'),
  ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000011', 1,
   now(), now() + interval '6 months');
select test.ok(test.raises($q$select test.visit('10000000-0000-4000-a000-000000000012', 20000,
                 '{30000000-0000-4000-a000-000000000001}')$q$, 'reward_not_available'), 'expired reward refused');
select test.ok(test.raises($q$select test.visit('10000000-0000-4000-a000-000000000012', 20000,
                 '{30000000-0000-4000-a000-000000000002}')$q$, 'reward_not_available'), 'someone else''s reward refused');
rollback;

-- Referral coupon ---------------------------------------------------------------
begin;
set local role service_role;
select test.ok(test.raises($q$select test.visit('10000000-0000-4000-a000-000000000013', 11900,
   p_vouchers => (select array_agg(id) from public.vouchers where patient_id = '10000000-0000-4000-a000-000000000013'),
   p_new => true, p_treatment => true)$q$, 'voucher_minimum_not_met'),
  'welcome coupon needs £120+ before discounts');
select test.ok(test.raises($q$select test.visit('10000000-0000-4000-a000-000000000013', 15000,
   p_vouchers => (select array_agg(id) from public.vouchers where patient_id = '10000000-0000-4000-a000-000000000013'),
   p_new => false, p_treatment => true)$q$, 'new_patient_not_confirmed'),
  'welcome coupon needs "confirmed new patient (checked in Fresha)"');
select test.ok(test.raises($q$select test.visit('10000000-0000-4000-a000-000000000013', 15000,
   p_vouchers => (select array_agg(id) from public.vouchers where patient_id = '10000000-0000-4000-a000-000000000013'),
   p_new => true, p_treatment => false)$q$, 'voucher_treatment_not_confirmed'),
  'voucher needs staff to confirm a treatment (not products/prescription)');
select test.ok((select (r->>'paid_pence')::int = 13000 and (r->>'stamps_given')::int = 1
                       and r->>'thank_you_voucher_to' = 'Alex'
                  from test.visit('10000000-0000-4000-a000-000000000013', 15000,
                    p_vouchers => (select array_agg(id) from public.vouchers where patient_id = '10000000-0000-4000-a000-000000000013'),
                    p_new => true, p_treatment => true) r),
  'friend: £150 - £20 coupon = £130 paid -> 1 stamp; referrer thanked');
select test.ok((select count(*) = 1 and min(value_pence) = 2000
                       and min(expires_at)::date = (now() + interval '3 months')::date
                  from public.vouchers where patient_id = '10000000-0000-4000-a000-000000000011' and kind = 'thank_you'),
  'referrer gets one £20 thank-you voucher, 3-month expiry');
select test.ok((select confirmed_new_patient_at is not null from public.referrals
                 where referred_id = '10000000-0000-4000-a000-000000000013'), 'referral marked confirmed');
rollback;

-- Manager code lock-out and staff linking ---------------------------------------
begin;
set local role service_role;
select public.try_manager_code('00000000-0000-4000-a000-000000000002', null, '000000') from generate_series(1, 5);
select test.ok(test.raises($q$select public.try_manager_code('00000000-0000-4000-a000-000000000002', null, '123456')$q$,
  'manager_code_locked'), '5 wrong manager codes in 15 minutes lock the login');
rollback;

begin;
select test.ok(public.try_manager_code('00000000-0000-4000-a000-000000000002', null, '123456'), 'right manager code accepted');
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000031', 'vik@dermaskin.co.uk'),
  ('00000000-0000-4000-a000-000000000032', 'someone@example.com');
select test.ok(public.link_staff_login('00000000-0000-4000-a000-000000000031', 'Vik@Dermaskin.co.uk')
               = (select id from public.staff where email = 'vik@dermaskin.co.uk'), 'manager login links on first sign-in');
select test.ok(public.link_staff_login('00000000-0000-4000-a000-000000000032', 'vik@dermaskin.co.uk') is null,
  'another account cannot take over a linked staff login');
select test.ok(public.link_staff_login('00000000-0000-4000-a000-000000000032', 'someone@example.com') is null,
  'non-staff email is not linked');
select test.ok((select role = 'receptionist' and display_name = 'Receptionist' from public.staff
                 where email = 'manchester@dermaskin.co.uk'), 'shared reception login exists');
rollback;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-000000000002"}';
do $$ begin
  perform public.record_visit('10000000-0000-4000-a000-000000000012', null, null, 100000);
  raise exception 'FAIL: browser recorded a visit';
exception when insufficient_privilege then raise notice 'pass: browsers cannot record visits (even staff)'; end $$;
rollback;

\echo 'ALL DATABASE TESTS PASSED'
