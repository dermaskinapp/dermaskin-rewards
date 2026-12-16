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
  marketingOptIn: boolean;
};

export type Redeemable = {
  id: string;
  type: "reward" | "offer" | "voucher";
  label: string;
  valuePence: number;
  expiresAt: string;
  minTotalPence?: number;
  voucherKind?: "welcome" | "thank_you";
  /** Personal offer: using it means no stamps for this visit. */
  noStamps?: boolean;
};

export type VisitContext = {
  patient: PatientRow;
  stampsToday: number;
  isNewPatient: boolean;
  referredBy: string | null;
  items: Redeemable[];
};

const patientColumns =
  "id, full_name, mobile, member_code, stamps_total, last_visit_at, marketing_opt_in";

function toRow(p: Record<string, unknown>): PatientRow {
  return {
    id: p.id as string,
    fullName: p.full_name as string,
    mobile: p.mobile as string,
    memberCode: p.member_code as string,
    stampsTotal: p.stamps_total as number,
    lastVisitAt: (p.last_visit_at as string | null) ?? null,
    marketingOptIn: Boolean(p.marketing_opt_in),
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
  else if (/^[A-Za-z0-9]{8}$/.test(q) && /\d/.test(q))
    request = request.eq("member_code", q.toUpperCase());
  else
    request = request
      .ilike("full_name", `%${q.replace(/[%_\\]/g, "")}%`)
      .order("full_name");
  const { data } = await request;
  return (data ?? []).map(toRow);
}

/** One patient by id (null if their account no longer exists). */
export async function getPatientRow(id: string): Promise<PatientRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createAdminClient()
    .from("patients")
    .select(patientColumns)
    .eq("id", id)
    .maybeSingle();
  return data ? toRow(data) : null;
}

export async function findPatientByMemberCode(code: string) {
  const { data } = await createAdminClient()
    .from("patients")
    .select("id")
    .eq("member_code", code)
    .maybeSingle();
  return data?.id as string | undefined;
}

const gbpWhole = (pence: number) =>
  `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;

/** Everything reception needs to record a visit for one patient. */
export async function getVisitContext(
  patientId: string,
): Promise<VisitContext | null> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data: p } = await admin
    .from("patients")
    .select(patientColumns)
    .eq("id", patientId)
    .maybeSingle();
  if (!p) return null;

  const [today, visitCount, referral, rewards, offers, vouchers] =
    await Promise.all([
      admin
        .from("visits")
        .select("stamps")
        .eq("patient_id", patientId)
        .eq("uk_date", ukDate())
        .is("refunded_at", null),
      admin
        .from("visits")
        .select("id", { count: "exact", head: true })
        .eq("patient_id", patientId),
      admin
        .from("referrals")
        .select(
          "confirmed_new_patient_at, referrer:patients!referrals_referrer_id_fkey(full_name)",
        )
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
        .select("id, name, value_pence, use_by, no_stamps")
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
      label: o.no_stamps
        ? `${o.name} (personal offer: no stamps this visit)`
        : o.name,
      valuePence: o.value_pence,
      expiresAt: o.use_by,
      noStamps: o.no_stamps,
    })),
    ...(vouchers.data ?? []).map((v) => ({
      id: v.id,
      type: "voucher" as const,
      label:
        v.kind === "welcome"
          ? `${gbpWhole(v.value_pence)} welcome coupon (referred friend)`
          : `${gbpWhole(v.value_pence)} thank-you voucher (referral)`,
      valuePence: v.value_pence,
      expiresAt: v.expires_at,
      minTotalPence: v.min_total_pence,
      voucherKind: v.kind,
    })),
  ];

  const ref = referral.data as {
    confirmed_new_patient_at: string | null;
    referrer: { full_name: string } | null;
  } | null;
  return {
    patient: toRow(p),
    stampsToday: (today.data ?? []).reduce(
      (sum, v) => sum + (v.stamps as number),
      0,
    ),
    isNewPatient: (visitCount.count ?? 0) === 0,
    referredBy:
      ref && !ref.confirmed_new_patient_at
        ? (ref.referrer?.full_name ?? "a friend")
        : null,
    items,
  };
}

// ---------------------------------------------------------------------------
// History, refunds and corrections
// ---------------------------------------------------------------------------
export type VisitHistoryRow = {
  id: string;
  visitedAt: string;
  siteName: string;
  staffName: string;
  totalPence: number;
  discountPence: number;
  paidPence: number;
  stamps: number;
  managerCodeUsed: boolean;
  redeemed: string[];
  refundedAt: string | null;
  refundReason: string | null;
};

export type StampChangeRow = {
  id: number;
  createdAt: string;
  kind: "removal" | "refund" | "paper_transfer";
  stamps: number;
  reason: string;
  staffName: string;
  siteName: string;
  managerCodeUsed: boolean;
};

export type RewardRow = {
  id: string;
  cardNumber: number;
  valuePence: number;
  issuedAt: string;
  expiresAt: string;
  status: "ready" | "used" | "expired" | "withdrawn" | "absorbed";
  note: string | null;
};

export type PatientHistory = {
  patient: PatientRow;
  visits: VisitHistoryRow[];
  changes: StampChangeRow[];
  rewards: RewardRow[];
  paperStamps: number;
};

const redemptionLabel = (r: { item_type: string; value_pence: number }) =>
  `${gbpWhole(r.value_pence)} ${r.item_type === "reward" ? "loyalty reward" : r.item_type === "offer" ? "offer" : "voucher"}`;

export function rewardStatus(
  r: {
    used_at: string | null;
    withdrawn_at: string | null;
    absorbed_at: string | null;
    expires_at: string;
  },
  now = new Date(),
): RewardRow["status"] {
  if (r.absorbed_at) return "absorbed";
  if (r.withdrawn_at) return "withdrawn";
  if (r.used_at) return "used";
  if (new Date(r.expires_at) <= now) return "expired";
  return "ready";
}

/** Visits, stamp corrections and rewards for one patient (newest first). */
export async function getPatientHistory(
  patientId: string,
): Promise<PatientHistory | null> {
  const admin = createAdminClient();
  const { data: p } = await admin
    .from("patients")
    .select(patientColumns)
    .eq("id", patientId)
    .maybeSingle();
  if (!p) return null;

  const [visits, changes, rewards] = await Promise.all([
    admin
      .from("visits")
      .select(
        "id, visited_at, total_pence, discount_pence, paid_pence, stamps, manager_code_used, refunded_at, refund_reason, " +
          "site:sites(name), staff:staff!visits_staff_id_fkey(display_name), visit_redemptions(item_type, value_pence)",
      )
      .eq("patient_id", patientId)
      .order("visited_at", { ascending: false })
      .limit(50),
    admin
      .from("stamp_entries")
      .select(
        "id, created_at, kind, stamps, reason, manager_code_used, site:sites(name), staff:staff(display_name)",
      )
      .eq("patient_id", patientId)
      .neq("kind", "visit")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("rewards")
      .select(
        "id, card_number, value_pence, issued_at, expires_at, used_at, withdrawn_at, withdrawn_reason, absorbed_at",
      )
      .eq("patient_id", patientId)
      .order("issued_at", { ascending: false }),
  ]);
  if (visits.error) console.error("[history:visits]", visits.error);
  if (changes.error) console.error("[history:changes]", changes.error);

  type Named = { name?: string; display_name?: string } | null;
  const visitRows = (visits.data ?? []) as unknown as Record<string, unknown>[];
  const changeRows = (changes.data ?? []) as unknown as Record<
    string,
    unknown
  >[];

  const changeList: StampChangeRow[] = changeRows.map((c) => ({
    id: c.id as number,
    createdAt: c.created_at as string,
    kind: c.kind as StampChangeRow["kind"],
    stamps: c.stamps as number,
    reason: (c.reason as string) ?? "",
    staffName: (c.staff as Named)?.display_name ?? "Staff",
    siteName: (c.site as Named)?.name ?? "",
    managerCodeUsed: Boolean(c.manager_code_used),
  }));

  return {
    patient: toRow(p),
    visits: visitRows.map((v) => ({
      id: v.id as string,
      visitedAt: v.visited_at as string,
      siteName: (v.site as Named)?.name ?? "",
      staffName: (v.staff as Named)?.display_name ?? "Staff",
      totalPence: v.total_pence as number,
      discountPence: v.discount_pence as number,
      paidPence: v.paid_pence as number,
      stamps: v.stamps as number,
      managerCodeUsed: Boolean(v.manager_code_used),
      redeemed: (
        (v.visit_redemptions as { item_type: string; value_pence: number }[]) ??
        []
      ).map(redemptionLabel),
      refundedAt: (v.refunded_at as string | null) ?? null,
      refundReason: (v.refund_reason as string | null) ?? null,
    })),
    changes: changeList,
    rewards: (rewards.data ?? []).map((r) => ({
      id: r.id,
      cardNumber: r.card_number,
      valuePence: r.value_pence,
      issuedAt: r.issued_at,
      expiresAt: r.expires_at,
      status: rewardStatus(r),
      note: r.withdrawn_reason ?? null,
    })),
    paperStamps: changeList
      .filter((c) => c.kind === "paper_transfer")
      .reduce((sum, c) => sum + c.stamps, 0),
  };
}
