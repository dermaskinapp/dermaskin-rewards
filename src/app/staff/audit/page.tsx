import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listSites, requireManager } from "@/lib/auth/staff";
import {
  getAuditLog,
  listStaffForFilter,
  parseAuditFilters,
  type AuditFilters,
} from "@/lib/audit";
import { auditActions, auditSummary, auditTitle } from "@/lib/audit-text";

export const metadata: Metadata = { title: "Audit log | Dermaskin Reception" };

const when = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
});

export default function AuditPage({ searchParams }: PageProps<"/staff/audit">) {
  return (
    <main>
      <h1 className="text-2xl font-extrabold">Audit log</h1>
      <p className="text-base">
        Everything staff have done, newest first. Entries can&apos;t be changed
        or deleted.
      </p>
      <Suspense fallback={<p className="mt-4">Loading…</p>}>
        <AuditContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const selectClass =
  "mt-1 min-h-12 w-full rounded-xl border border-navy/25 bg-white px-3 text-base";

function pageHref(f: AuditFilters, before: number) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, before }))
    if (v !== undefined && v !== "") q.set(k, String(v));
  return `/staff/audit?${q}`;
}

async function AuditContent({
  searchParams,
}: {
  searchParams: PageProps<"/staff/audit">["searchParams"];
}) {
  await requireManager();
  const filters = parseAuditFilters(await searchParams);
  const [{ rows, hasMore }, staff, sites] = await Promise.all([
    getAuditLog(filters),
    listStaffForFilter(),
    listSites(),
  ]);

  return (
    <>
      <form
        method="get"
        className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-3"
      >
        <label className="text-sm font-semibold">
          From
          <input
            type="date"
            name="from"
            defaultValue={filters.from}
            className={selectClass}
          />
        </label>
        <label className="text-sm font-semibold">
          To
          <input
            type="date"
            name="to"
            defaultValue={filters.to}
            className={selectClass}
          />
        </label>
        <label className="text-sm font-semibold">
          Staff
          <select
            name="staff"
            defaultValue={filters.staff ?? ""}
            className={selectClass}
          >
            <option value="">Everyone</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Site
          <select
            name="site"
            defaultValue={filters.site ?? ""}
            className={selectClass}
          >
            <option value="">All sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          What
          <select
            name="action"
            defaultValue={filters.action ?? ""}
            className={selectClass}
          >
            <option value="">Everything</option>
            {auditActions.map((a) => (
              <option key={a} value={a}>
                {auditTitle(a)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="min-h-12 flex-1 rounded-xl bg-navy px-4 font-bold text-white"
          >
            Show
          </button>
          <Link
            href="/staff/audit"
            className="flex min-h-12 items-center px-2 text-sm font-semibold underline"
          >
            Clear
          </Link>
        </div>
      </form>

      {rows.length === 0 ? <p className="mt-6">No entries match.</p> : null}
      <ol className="mt-4 space-y-2">
        {rows.map((r) => {
          const summary = auditSummary(r);
          return (
            <li key={r.id} className="rounded-xl bg-white px-4 py-3">
              <p className="text-sm">
                {when.format(new Date(r.createdAt))} · {r.staffName}
                {r.siteName ? ` · ${r.siteName}` : ""}
              </p>
              <p className="font-bold">
                {auditTitle(r.action)}
                {r.patientName ? (
                  <>
                    {" "}
                    ·{" "}
                    {r.patientName === "Deleted account" ? (
                      r.patientName
                    ) : (
                      <Link
                        href={`/staff/patient/${r.patientId}/history`}
                        className="underline"
                      >
                        {r.patientName}
                      </Link>
                    )}
                  </>
                ) : null}
              </p>
              {summary ? <p className="text-sm">{summary}</p> : null}
              {r.reason ? <p className="text-sm">Reason: {r.reason}</p> : null}
            </li>
          );
        })}
      </ol>
      {hasMore ? (
        <p className="mt-4">
          <Link
            href={pageHref(filters, rows[rows.length - 1].id)}
            className="inline-flex min-h-11 items-center font-bold underline"
          >
            Older entries →
          </Link>
        </p>
      ) : null}
    </>
  );
}
