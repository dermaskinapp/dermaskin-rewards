import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { normaliseReferralCode } from "@/lib/signup";

/** First name of the patient who owns a referral code (shown on the join page). */
export async function referrerFirstName(code: string | null | undefined): Promise<string | null> {
  const normalised = normaliseReferralCode(code);
  if (!normalised) return null;
  const { data } = await createAdminClient()
    .from("patients")
    .select("full_name")
    .eq("referral_code", normalised)
    .maybeSingle();
  return data ? String(data.full_name).split(" ")[0] : null;
}
