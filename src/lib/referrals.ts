import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { normaliseReferralCode } from "@/lib/signup";
import {
  friendStatus,
  type FriendStatus,
  type VoucherFacts,
} from "@/lib/referral-text";

/** First name of the patient who owns a referral code (shown on the join page). */
export async function referrerFirstName(
  code: string | null | undefined,
): Promise<string | null> {
  const normalised = normaliseReferralCode(code);
  if (!normalised) return null;
  const { data } = await createAdminClient()
    .from("patients")
    .select("full_name")
    .eq("referral_code", normalised)
    .maybeSingle();
  return data ? String(data.full_name).split(" ")[0] : null;
}

export type MyReferrals = {
  code: string;
  friends: { joinedAt: string; status: FriendStatus }[];
  earnedPence: number;
};

/**
 * The signed-in patient's referrals. Friends are shown only as "a friend
 * joined on <date>" with a status: never their name or other details.
 */
export async function getMyReferrals(
  patientId: string,
): Promise<MyReferrals | null> {
  const admin = createAdminClient();
  const { data: me } = await admin
    .from("patients")
    .select("referral_code")
    .eq("id", patientId)
    .maybeSingle();
  if (!me) return null;
  const { data: referrals } = await admin
    .from("referrals")
    .select("id, created_at")
    .eq("referrer_id", patientId)
    .order("created_at", { ascending: false });
  const ids = (referrals ?? []).map((r) => r.id);
  const { data: vouchers } = ids.length
    ? await admin
        .from("vouchers")
        .select(
          "referral_id, kind, value_pence, used_at, withdrawn_at, expires_at",
        )
        .in("referral_id", ids)
    : { data: [] };

  const facts = (
    referralId: string,
    kind: "welcome" | "thank_you",
  ): VoucherFacts => {
    const list = (vouchers ?? []).filter(
      (v) => v.referral_id === referralId && v.kind === kind,
    );
    // Prefer one that is still standing; otherwise the most recent withdrawn one.
    const v = list.find((x) => !x.withdrawn_at) ?? list[0];
    return v
      ? {
          usedAt: v.used_at,
          withdrawnAt: v.withdrawn_at,
          expiresAt: v.expires_at,
        }
      : null;
  };

  return {
    code: me.referral_code,
    friends: (referrals ?? []).map((r) => ({
      joinedAt: r.created_at,
      status: friendStatus(facts(r.id, "welcome"), facts(r.id, "thank_you")),
    })),
    earnedPence: (vouchers ?? [])
      .filter((v) => v.kind === "thank_you" && !v.withdrawn_at)
      .reduce((sum, v) => sum + v.value_pence, 0),
  };
}
