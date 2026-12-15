import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ReadyItem = {
  id: string;
  kind: "reward" | "offer" | "voucher";
  title: string;
  valuePence: number;
  useBy: string;
  note: string;
};

/**
 * The signed-in patient's rewards, active offers and vouchers that can be used
 * now, soonest to expire first. Reads through row-level security, so a patient
 * only ever sees their own.
 */
export async function getReadyToUse(patientId: string): Promise<ReadyItem[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const [rewards, offers, vouchers] = await Promise.all([
    supabase
      .from("rewards")
      .select("id, value_pence, expires_at")
      .eq("patient_id", patientId)
      .is("used_at", null)
      .is("withdrawn_at", null)
      .gt("expires_at", now),
    supabase
      .from("patient_offers")
      .select("id, name, value_pence, use_by")
      .eq("patient_id", patientId)
      .not("activated_at", "is", null)
      .is("used_at", null)
      .is("withdrawn_at", null)
      .gt("use_by", now),
    supabase
      .from("vouchers")
      .select("id, kind, value_pence, expires_at")
      .eq("patient_id", patientId)
      .is("used_at", null)
      .is("withdrawn_at", null)
      .gt("expires_at", now),
  ]);

  const items: ReadyItem[] = [
    ...(rewards.data ?? []).map((r) => ({
      id: r.id,
      kind: "reward" as const,
      title: "Loyalty reward",
      valuePence: r.value_pence,
      useBy: r.expires_at,
      note: "Any treatment (not prescription medication).",
    })),
    ...(offers.data ?? []).map((o) => ({
      id: o.id,
      kind: "offer" as const,
      title: o.name,
      valuePence: o.value_pence,
      useBy: o.use_by,
      note: "Show your QR code at reception.",
    })),
    ...(vouchers.data ?? []).map((v) => ({
      id: v.id,
      kind: "voucher" as const,
      title: v.kind === "welcome" ? "Welcome coupon" : "Thank-you voucher",
      valuePence: v.value_pence,
      useBy: v.expires_at,
      note: "On a treatment of £120 or more (not products or prescription medication).",
    })),
  ];
  return items.sort((a, b) => a.useBy.localeCompare(b.useBy));
}
