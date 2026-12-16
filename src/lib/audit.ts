import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { nextDay, ukDayStart } from "@/lib/money";

export const AUDIT_PAGE_SIZE = 50;

export type AuditFilters = {
  from?: string; // YYYY-MM-DD (UK)
  to?: string; // YYYY-MM-DD (UK), inclusive
  staff?: string;
  site?: string;
  action?: string;
  before?: number; // id cursor for "older entries"
};

export type AuditRow = {
  id: number;
  createdAt: string;
  staffName: string;
  siteName: string;
  action: string;
  patientId: string | null;
  patientName: string | null;
  reason: string | null;
  managerCodeUsed: boolean;
  details: Record<string, unknown>;
};

const isDate = (v?: string) =>
  Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)));
const isUuid = (v?: string) => Boolean(v && /^[0-9a-f-]{36}$/i.test(v));

/** Reads filters from the page address, ignoring anything malformed. */
export function parseAuditFilters(
  sp: Record<string, string | string[] | undefined>,
): AuditFilters {
  const one = (k: string) =>
    typeof sp[k] === "string" ? (sp[k] as string) : undefined;
  const before = Number(one("before"));
  return {
    from: isDate(one("from")) ? one("from") : undefined,
    to: isDate(one("to")) ? one("to") : undefined,
    staff: isUuid(one("staff")) ? one("staff") : undefined,
    site: isUuid(one("site")) ? one("site") : undefined,
    action:
      one("action") && /^[a-z_]{3,40}$/.test(one("action")!)
        ? one("action")
        : undefined,
    before: Number.isInteger(before) && before > 0 ? before : undefined,
  };
}

/** Newest first. Returns one page plus whether older entries exist. */
export async function getAuditLog(
  f: AuditFilters,
): Promise<{ rows: AuditRow[]; hasMore: boolean }> {
  const admin = createAdminClient();
  let q = admin
    .from("audit_log")
    .select(
      "id, created_at, staff_id, staff_name, site_id, action, patient_id, reason, manager_code_used, details",
    )
    .order("id", { ascending: false })
    .limit(AUDIT_PAGE_SIZE + 1);
  if (f.from) q = q.gte("created_at", ukDayStart(f.from));
  if (f.to) q = q.lt("created_at", ukDayStart(nextDay(f.to)));
  if (f.staff) q = q.eq("staff_id", f.staff);
  if (f.site) q = q.eq("site_id", f.site);
  if (f.action) q = q.eq("action", f.action);
  if (f.before) q = q.lt("id", f.before);
  const { data, error } = await q;
  if (error) {
    console.error("[audit]", error);
    return { rows: [], hasMore: false };
  }
  const page = (data ?? []).slice(0, AUDIT_PAGE_SIZE);

  // Names are looked up now: the log itself holds only IDs, so a deleted
  // patient shows as "Deleted account" rather than leaving personal data behind.
  const patientIds = [
    ...new Set(page.map((r) => r.patient_id).filter(Boolean)),
  ] as string[];
  const siteIds = [
    ...new Set(page.map((r) => r.site_id).filter(Boolean)),
  ] as string[];
  const [patients, sites] = await Promise.all([
    patientIds.length
      ? admin.from("patients").select("id, full_name").in("id", patientIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    siteIds.length
      ? admin.from("sites").select("id, name").in("id", siteIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const patientName = new Map(
    (patients.data ?? []).map((p) => [p.id, p.full_name as string]),
  );
  const siteName = new Map(
    (sites.data ?? []).map((s) => [s.id, s.name as string]),
  );

  return {
    hasMore: (data ?? []).length > AUDIT_PAGE_SIZE,
    rows: page.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      staffName: r.staff_name ?? "System",
      siteName: r.site_id ? (siteName.get(r.site_id) ?? "Unknown site") : "",
      action: r.action,
      patientId: r.patient_id,
      patientName: r.patient_id
        ? (patientName.get(r.patient_id) ?? "Deleted account")
        : null,
      reason: r.reason,
      managerCodeUsed: r.manager_code_used,
      details: (r.details as Record<string, unknown>) ?? {},
    })),
  };
}

export async function listStaffForFilter() {
  const { data } = await createAdminClient()
    .from("staff")
    .select("id, display_name")
    .order("display_name");
  return (data ?? []).map((s) => ({
    id: s.id as string,
    name: s.display_name as string,
  }));
}
