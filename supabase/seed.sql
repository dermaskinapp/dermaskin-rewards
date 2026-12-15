-- Development-only sample data. Never run against production.
-- All people here are fictional; emails use the reserved example.com domain.

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000001', 'manager@example.com'),
  ('00000000-0000-4000-a000-000000000002', 'reception@example.com'),
  ('00000000-0000-4000-a000-000000000011', 'alex.patient@example.com'),
  ('00000000-0000-4000-a000-000000000012', 'sam.patient@example.com'),
  ('00000000-0000-4000-a000-000000000013', 'jo.friend@example.com');

insert into public.staff (id, user_id, display_name, email, role) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'Test Manager', 'manager@example.com', 'manager'),
  ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000002', 'Test Reception', 'reception@example.com', 'receptionist');

insert into public.patients
  (id, user_id, full_name, mobile, email, date_of_birth, marketing_opt_in, member_code, referral_code)
values
  ('10000000-0000-4000-a000-000000000011', '00000000-0000-4000-a000-000000000011',
   'Alex Example', '07700 900001', 'alex.patient@example.com', '1990-03-14', true, 'ALEX2345', 'ALEXREF'),
  ('10000000-0000-4000-a000-000000000012', '00000000-0000-4000-a000-000000000012',
   'Sam Sample', '07700 900002', 'sam.patient@example.com', '1985-12-02', false, 'SAM23456', 'SAMREF2');

insert into public.patients
  (id, user_id, full_name, mobile, email, date_of_birth, marketing_opt_in, referred_by, member_code, referral_code)
values
  ('10000000-0000-4000-a000-000000000013', '00000000-0000-4000-a000-000000000013',
   'Jo Friend', '07700 900003', 'jo.friend@example.com', '1995-07-21', true,
   '10000000-0000-4000-a000-000000000011', 'JOFRIEND', 'JOREF23');

insert into public.referrals (referrer_id, referred_id) values
  ('10000000-0000-4000-a000-000000000011', '10000000-0000-4000-a000-000000000013');

insert into public.vouchers (patient_id, kind, referral_id, expires_at)
select '10000000-0000-4000-a000-000000000013', 'welcome', r.id, now() + interval '3 months'
  from public.referrals r where r.referred_id = '10000000-0000-4000-a000-000000000013';

-- Alex: one past visit at Manchester, £360 paid -> 4 stamps.
insert into public.visits
  (id, patient_id, site_id, staff_id, visited_at, uk_date, total_pence, paid_pence, stamps)
select '20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000011', s.id,
       '00000000-0000-4000-a000-000000000002', now() - interval '30 days',
       ((now() - interval '30 days') at time zone 'Europe/London')::date, 36000, 36000, 4
  from public.sites s where s.slug = 'manchester';

insert into public.stamp_entries (patient_id, visit_id, kind, stamps, uk_date, site_id, staff_id)
select v.patient_id, v.id, 'visit', v.stamps, v.uk_date, v.site_id, v.staff_id
  from public.visits v where v.id = '20000000-0000-4000-a000-000000000001';

update public.patients set last_visit_at = now() - interval '30 days'
 where id = '10000000-0000-4000-a000-000000000011';

select public.set_manager_code('123456', '00000000-0000-4000-a000-000000000001');
