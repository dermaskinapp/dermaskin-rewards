import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ukDate } from "@/lib/money";
import { normaliseUkMobile } from "@/lib/signup";

export type PatientRow = {
  id: string;
  fullName: string;
  mobile: string;
  memberCode: string;
  stampsTotal: number;
  lastVisitAt: string | null;
};

export type Redeemable = {
  id: string;
  type: "reward" | "offer" | "voucher";
  label: string;
  valuePence: number;
  expiresAt: string;
  minTotalPence?: number;
  voucherKind?: "welcome" | "thank_you";
};

export type VisitContext = {
  patient: PatientRow;
  stampsToday: number;
  isNewPatient: boolean;
  referredBy: string | null;
  items: Redeemable[];
};

const patientColumns = "id, full_name, mobile, member_code, stamps_total, last_visit_at";

function toRow(p: Record<string, unknown>): PatientRow {
  return {
    id: p.id as string,
    fullName: p.full_name as string,
    mobile: p.mobile as string,
    memberCode: p.member_code as string,
    stampsTotal: p.stamps_total as number,
    lastVisitAt: (p.last_visit_at as string | null) ?? null,
  };
}

/** Find patients by name, mobile, member code or email. */
export async function searchPatients(query: string): Promise<PatientRow[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const admin = createAdminClient();
  const mobile = normaliseUkMobile(q);
  let request = admin.from("patients").select(patientColumns).limit(20);
  if (mobile) request = request.eq("mobile", mobile);
  else if (q.includes("@")) request = request.ilike("email", q);
  else if (/^[A-Za-z0-9]{8}$/.test(q) && /\d/.test(q)) request = request.eq("member_code", q.toUpperCase());
  else request = request.ilike("full_name", `%${q.replace(/[%_\\]/g, "")}%`).order("full_name");
  const { data } = await request;
  return (data ?? []).map(toRow);
}

export async function findPatientByMemberCode(code: string) {
  const { data } = await createAdminClient()
    .from("patients")
    .select("id")
    .eq("member_code", code)
    .maybeSingle();
  return data?.id as string | undefined;
}

const gbpWhole = (pence: number) => `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;

/** Everything reception needs to record a visit for one patient. */
export async function getVisitContext(patientId: string): Promise<VisitContext | null> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data: p } = await admin.from("patients").select(patientColumns).eq("id", patientId).maybeSingle();
  if (!p) return null;

  const [today, visitCount, referral, rewards, offers, vouchers] = await Promise.all([
    admin.from("visits").select("stamps").eq("patient_id", patientId).eq("uk_date", ukDate()).is("refunded_at", null),
    admin.from("visits").select("id", { count: "exact", head: true }).eq("patient_id", patientId),
    admin
      .from("referrals")
      .select("confirmed_new_patient_at, referrer:patients!referrals_referrer_id_fkey(full_name)")
      .eq("referred_id", patientId)
      .maybeSingle(),
    admin
      .from("rewards")
      .select("id, value_pence, expires_at")
      .eq("patient_id", patientId)
      .is("used_at", null)
      .is("withdrawn_at", null)
      .gt("expires_at", now)
      .order("expires_at"),
    admin
      .from("patient_offers")
      .select("id, name, value_pence, use_by")
      .eq("patient_id", patientId)
      .not("activated_at", "is", null)
      .is("used_at", null)
      .is("withdrawn_at", null)
      .gt("use_by", now)
      .order("use_by"),
    admin
      .from("vouchers")
      .select("id, kind, value_pence, min_total_pence, expires_at")
      .eq("patient_id", patientId)
      .is("used_at", null)
      .is("withdrawn_at", null)
      .gt("expires_at", now)
      .order("expires_at"),
  ]);

  const items: Redeemable[] = [
    ...(rewards.data ?? []).map((r) => ({
      id: r.id,
      type: "reward" as const,
      label: `${gbpWhole(r.value_pence)} loyalty reward`,
      valuePence: r.value_pence,
      expiresAt: r.expires_at,
    })),
    ...(offers.data ?? []).map((o) => ({
      id: o.id,
      type: "offer" as const,
      label: o.name,
      valuePence: o.value_pence,
      expiresAt: o.use_by,
    })),
    ...(vouchers.data ?? []).map((v) => ({
      id: v.id,
      type: "voucher" as const,
      label: v.kind === "welcome" ? `${gbpWhole(v.value_pence)} welcome coupon (referred friend)` : `${gbpWhole(v.value_pence)} thank-you voucher (referral)`,
      valuePence: v.value_pence,
      expiresAt: v.expires_at,
      minTotalPence: v.min_total_pence,
      voucherKind: v.kind,
    })),
  ];

  const ref = referral.data as { confirmed_new_patient_at: string | null; referrer: { full_name: string } | null } | null;
  return {
    patient: toRow(p),
    stampsToday: (today.data ?? []).reduce((sum, v) => sum + (v.stamps as number), 0),
    isNewPatient: (visitCount.count ?? 0) === 0,
    referredBy: ref && !ref.confirmed_new_patient_at ? (ref.referrer?.full_name ?? "a friend") : null,
    items,
  };
}
