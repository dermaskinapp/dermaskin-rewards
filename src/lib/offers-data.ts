import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { OfferTemplateKey, PatientOffer } from "@/lib/offers";

export type OfferTemplate = {
  key: OfferTemplateKey;
  name: string;
  message: string;
  valuePence: number;
  activateDays: number;
  useDays: number;
};

export type Candidate = {
  id: string;
  fullName: string;
  mobile: string;
  dateOfBirth: string;
  lastVisitAt: string | null;
};

export async function getOfferTemplates(): Promise<OfferTemplate[]> {
  const { data } = await createAdminClient()
    .from("offer_templates")
    .select("key, name, patient_message, value_pence, activate_days, use_days");
  return (data ?? []).map((t) => ({
    key: t.key,
    name: t.name,
    message: t.patient_message,
    valuePence: t.value_pence,
    activateDays: t.activate_days,
    useDays: t.use_days,
  }));
}

/** Who would get this offer now (opted in, qualifying), plus how many opted out. */
export async function getOfferCandidates(key: OfferTemplateKey) {
  const { data, error } = await createAdminClient().rpc("offer_candidates", {
    p_key: key,
  });
  if (error) console.error("[offers:candidates]", error);
  const r = (data ?? { patients: [], opted_out_count: 0 }) as {
    patients: {
      id: string;
      full_name: string;
      mobile: string;
      date_of_birth: string;
      last_visit_at: string | null;
    }[];
    opted_out_count: number;
  };
  return {
    patients: r.patients.map(
      (p): Candidate => ({
        id: p.id,
        fullName: p.full_name,
        mobile: p.mobile,
        dateOfBirth: p.date_of_birth,
        lastVisitAt: p.last_visit_at,
      }),
    ),
    optedOut: r.opted_out_count,
  };
}

export type BatchRow = {
  id: string;
  name: string;
  approvedAt: string;
  approvedBy: string;
  count: number;
};

export async function getRecentBatches(): Promise<BatchRow[]> {
  const { data } = await createAdminClient()
    .from("offer_batches")
    .select(
      "id, name, approved_at, recipient_count, staff:staff!offer_batches_approved_by_fkey(display_name)",
    )
    .gt("recipient_count", 0)
    .order("approved_at", { ascending: false })
    .limit(10);
  return ((data ?? []) as unknown as Record<string, unknown>[]).map((b) => ({
    id: b.id as string,
    name: b.name as string,
    approvedAt: b.approved_at as string,
    approvedBy:
      (b.staff as { display_name?: string } | null)?.display_name ?? "Staff",
    count: b.recipient_count as number,
  }));
}

/** The signed-in patient's offers (read through row-level security). */
export async function getMyOffers(patientId: string): Promise<PatientOffer[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("patient_offers")
    .select(
      "id, name, patient_message, value_pence, sent_at, activate_by, activated_at, use_by, used_at, withdrawn_at, no_stamps",
    )
    .eq("patient_id", patientId)
    .order("sent_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((o) => ({
    id: o.id,
    name: o.name,
    message: o.patient_message,
    valuePence: o.value_pence,
    sentAt: o.sent_at,
    activateBy: o.activate_by,
    activatedAt: o.activated_at,
    useBy: o.use_by,
    usedAt: o.used_at,
    withdrawnAt: o.withdrawn_at,
    noStamps: o.no_stamps,
  }));
}
