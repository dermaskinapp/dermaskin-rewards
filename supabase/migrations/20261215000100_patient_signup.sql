-- Patient sign-up, in one transaction:
--   * creates the patient for a verified Supabase Auth user (idempotent),
--   * records marketing consent (via the existing trigger, source 'signup'),
--   * if a valid referral code was used: links the referrer, records the
--     referral and issues the friend's £20 welcome coupon (3-month expiry,
--     only on a treatment of £120+ before discounts).
-- Callable by the server only (service role).

create function public.create_patient_from_signup(
  p_user_id uuid,
  p_full_name text,
  p_mobile text,
  p_email text,
  p_date_of_birth date,
  p_marketing_opt_in boolean,
  p_referral_code text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_patient_id uuid;
  v_referrer_id uuid;
  v_referral_id uuid;
begin
  -- Already signed up (e.g. the verify step was retried): return as is.
  select id into v_patient_id from public.patients where user_id = p_user_id;
  if v_patient_id is not null then
    return v_patient_id;
  end if;

  if p_referral_code is not null and btrim(p_referral_code) <> '' then
    select id into v_referrer_id
      from public.patients
     where referral_code = upper(btrim(p_referral_code));
  end if;

  perform set_config('app.consent_source', 'signup', true);

  insert into public.patients
    (user_id, full_name, mobile, email, date_of_birth, marketing_opt_in,
     referred_by, last_sign_in_at)
  values
    (p_user_id, btrim(p_full_name), btrim(p_mobile), lower(btrim(p_email)),
     p_date_of_birth, coalesce(p_marketing_opt_in, false), v_referrer_id, now())
  returning id into v_patient_id;

  if v_referrer_id is not null then
    insert into public.referrals (referrer_id, referred_id)
    values (v_referrer_id, v_patient_id)
    returning id into v_referral_id;

    insert into public.vouchers
      (patient_id, kind, referral_id, value_pence, min_total_pence, expires_at)
    values
      (v_patient_id, 'welcome', v_referral_id, 2000, 12000, now() + interval '3 months');
  end if;

  return v_patient_id;
end;
$$;

revoke all on function public.create_patient_from_signup(uuid, text, text, text, date, boolean, text)
  from public, anon, authenticated;
grant execute on function public.create_patient_from_signup(uuid, text, text, text, date, boolean, text)
  to service_role;
