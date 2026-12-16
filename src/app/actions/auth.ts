"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normaliseEmail, parseSignup, type SignupDetails } from "@/lib/signup";
import {
  clearPending,
  getPendingEmail,
  getPendingSignup,
  setPending,
} from "@/lib/auth/pending";

/**
 * Runs a form action; if something unexpected fails (e.g. a missing key or
 * Supabase being down) the person sees a friendly message instead of a crash
 * page, and the real error goes to the server log (Vercel > Logs).
 */
async function guarded(
  name: string,
  run: () => Promise<FormState>,
): Promise<FormState> {
  try {
    return await run();
  } catch (error) {
    unstable_rethrow(error); // let redirects through
    console.error(`[auth:${name}] unexpected error`, error);
    return {
      message:
        "Sorry, something went wrong on our side. Please try again in a minute.",
    };
  }
}

export type FormState = {
  errors?: Partial<Record<string, string>>;
  message?: string;
  values?: Record<string, string>;
  /** Show a link to sign in instead (e.g. already registered). */
  suggestSignIn?: boolean;
};

function friendlyOtpError(error: { status?: number; message: string }): string {
  if (error.status === 429 || /rate|seconds/i.test(error.message)) {
    return "Please wait a minute before asking for another code.";
  }
  return "Sorry, we couldn't send a code just now. Please try again in a moment.";
}

async function emailBelongsToStaff(email: string) {
  const { data } = await createAdminClient()
    .from("staff")
    .select("id")
    .ilike("email", email.replace(/[%_\\]/g, ""))
    .eq("active", true)
    .maybeSingle();
  return !!data;
}

async function createPatient(userId: string, d: SignupDetails) {
  const { error } = await createAdminClient().rpc(
    "create_patient_from_signup",
    {
      p_user_id: userId,
      p_full_name: d.fullName,
      p_mobile: d.mobile,
      p_email: d.email,
      p_date_of_birth: d.dateOfBirth,
      p_marketing_opt_in: d.marketingOptIn,
      p_referral_code: d.referralCode,
    },
  );
  return error;
}

// ---------------------------------------------------------------------------
// Join: check details, then email a one-time code
// ---------------------------------------------------------------------------
async function startSignupImpl(formData: FormData): Promise<FormState> {
  const values = {
    fullName: String(formData.get("fullName") ?? ""),
    mobile: String(formData.get("mobile") ?? ""),
    email: String(formData.get("email") ?? ""),
    dateOfBirth: String(formData.get("dateOfBirth") ?? ""),
    marketingOptIn: formData.get("marketingOptIn") === "on" ? "on" : "",
    referralCode: String(formData.get("referralCode") ?? ""),
  };
  const parsed = parseSignup(values);
  if (!parsed.ok) return { errors: parsed.errors, values };
  const details = parsed.data;

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("patients")
    .select("id")
    .eq("email", details.email)
    .maybeSingle();
  if (existing) {
    return {
      values,
      message: "You already have an account with this email address.",
      suggestSignIn: true,
    };
  }
  if (await emailBelongsToStaff(details.email)) {
    return {
      values,
      errors: {
        email: "This is a staff email. Please use your personal email.",
      },
    };
  }

  const supabase = await createClient();

  // Already verified on this device but never finished sign-up: create now.
  const { data: auth } = await supabase.auth.getUser();
  if (auth.user && auth.user.email?.toLowerCase() === details.email) {
    const error = await createPatient(auth.user.id, details);
    if (error)
      return {
        values,
        message: "Sorry, something went wrong. Please try again.",
      };
    await clearPending();
    redirect("/card");
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: details.email,
    options: { shouldCreateUser: true },
  });
  if (error) return { values, message: friendlyOtpError(error) };

  await setPending(details.email, details);
  redirect("/verify");
}

// ---------------------------------------------------------------------------
// Sign in: email a one-time code to an existing account
// ---------------------------------------------------------------------------
async function startSignInImpl(formData: FormData): Promise<FormState> {
  const raw = String(formData.get("email") ?? "");
  const email = normaliseEmail(raw);
  if (!email)
    return {
      values: { email: raw },
      errors: { email: "Please enter a valid email address." },
    };

  const supabase = await createClient();
  // Staff accounts are created on their first sign-in (they're on the staff list).
  const staff = await emailBelongsToStaff(email);
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: staff },
  });
  if (error) {
    if (
      /signups? not allowed|not found|user/i.test(error.message) &&
      error.status !== 429
    ) {
      return {
        values: { email: raw },
        message:
          "We couldn't find an account with that email. Is it the one you joined with?",
      };
    }
    return { values: { email: raw }, message: friendlyOtpError(error) };
  }

  await setPending(email);
  redirect("/verify");
}

// ---------------------------------------------------------------------------
// Verify the code, finish sign-up if needed, open the card
// ---------------------------------------------------------------------------
async function verifyCodeImpl(formData: FormData): Promise<FormState> {
  const email = await getPendingEmail();
  if (!email) redirect("/sign-in");

  const token = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (token.length < 6 || token.length > 10) {
    return { errors: { code: "Please enter the code from your email." } };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });
  if (error || !data.user) {
    return {
      errors: {
        code: "That code didn't work or has expired. Check it, or send a new one.",
      },
    };
  }
  const user = data.user;
  const admin = createAdminClient();

  // Staff: link the login to their staff row and open the reception screen.
  if (user.email && (await emailBelongsToStaff(user.email))) {
    const { data: staffId } = await admin.rpc("link_staff_login", {
      p_user_id: user.id,
      p_email: user.email,
    });
    await clearPending();
    if (staffId) redirect("/staff");
    await supabase.auth.signOut();
    return {
      message: "This staff login is not set up correctly. Please ask Dr Vik.",
    };
  }

  const { data: patient } = await admin
    .from("patients")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (patient) {
    await admin
      .from("patients")
      .update({ last_sign_in_at: new Date().toISOString() })
      .eq("id", patient.id);
  } else {
    const parsed = parseSignup((await getPendingSignup()) ?? {});
    if (!parsed.ok || parsed.data.email !== user.email?.toLowerCase()) {
      // Signed in, but we don't have their details (e.g. joined on another device).
      await clearPending();
      redirect("/join?finish=1");
    }
    const createError = await createPatient(user.id, parsed.data);
    if (createError)
      return { message: "Sorry, something went wrong. Please try again." };
  }

  await clearPending();
  redirect("/card");
}

async function resendCodeImpl(): Promise<FormState> {
  const email = await getPendingEmail();
  if (!email) redirect("/sign-in");
  const signup = await getPendingSignup();
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: signup !== null || (await emailBelongsToStaff(email)),
    },
  });
  if (error) return { message: friendlyOtpError(error) };
  return { message: "We've sent a new code." };
}

export async function signOut() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch (error) {
    console.error("[auth:signOut] unexpected error", error);
  }
  redirect("/");
}

// ---------------------------------------------------------------------------
// Actions called by the forms
// ---------------------------------------------------------------------------
export async function startSignup(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const result = await guarded("startSignup", () => startSignupImpl(formData));
  // Keep what they typed if we hit an unexpected error.
  if (!result.values && result.message) {
    result.values = Object.fromEntries(
      [
        "fullName",
        "mobile",
        "email",
        "dateOfBirth",
        "marketingOptIn",
        "referralCode",
      ].map((k) => [k, String(formData.get(k) ?? "")]),
    );
  }
  return result;
}

export async function startSignIn(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return guarded("startSignIn", () => startSignInImpl(formData));
}

export async function verifyCode(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return guarded("verifyCode", () => verifyCodeImpl(formData));
}

export async function resendCode(): Promise<FormState> {
  return guarded("resendCode", () => resendCodeImpl());
}
