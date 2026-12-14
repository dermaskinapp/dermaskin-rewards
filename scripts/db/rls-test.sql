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

\echo 'ALL DATABASE TESTS PASSED'
