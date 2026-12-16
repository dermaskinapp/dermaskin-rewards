import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireStaffAndSite } from "@/lib/auth/staff";
import { formatPence } from "@/lib/money";
import {
  getPatientHistory,
  type RewardRow,
  type StampChangeRow,
} from "@/lib/staff-data";
import { PaperTransfer, RefundVisit, RemoveStamps } from "./Corrections";

export const metadata: Metadata = {
  title: "History and corrections | Dermaskin Reception",
};

const when = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
});
const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});
const stampWord = (n: number) =>
  `${n} ${Math.abs(n) === 1 ? "stamp" : "stamps"}`;

export default function HistoryPage({
  params,
}: PageProps<"/staff/patient/[id]/history">) {
  return (
    <Suspense fallback={<p>Loading history…</p>}>
      <History params={params} />
    </Suspense>
  );
}

const changeLabel: Record<StampChangeRow["kind"], string> = {
  removal: "Stamps removed",
  refund: "Visit refunded",
  paper_transfer: "Paper card transfer",
};

const rewardLabel: Record<RewardRow["status"], string> = {
  ready: "Ready to use",
  used: "Used",
  expired: "Expired",
  withdrawn: "Withdrawn",
  absorbed: "Used; stamps later refunded (clinic absorbed)",
};

async function History({
  params,
}: {
  params: PageProps<"/staff/patient/[id]/history">["params"];
}) {
  const { id } = await params;
  const { staff } = await requireStaffAndSite();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const history = await getPatientHistory(id);
  if (!history) notFound();
  const { patient, visits, changes, rewards } = history;

  return (
    <main className="space-y-6">
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <p>
          <Link
            href={`/staff/patient/${patient.id}`}
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            ← Back to visit screen
          </Link>
        </p>
        <h1 className="text-2xl font-extrabold">{patient.fullName}</h1>
        <p className="text-sm">
          {patient.mobile} · {patient.memberCode}
        </p>
        <p className="mt-2 text-lg">
          Card <strong>{patient.stampsTotal % 10}/10</strong> ·{" "}
          {stampWord(patient.stampsTotal)} in total
        </p>
        <p className="text-sm">
          Offers: <strong>{patient.marketingOptIn ? "on" : "off"}</strong> (the
          patient changes this in their app)
        </p>
        {staff.role === "manager" ? (
          <Link
            href={`/staff/offers/personal?patient=${patient.id}`}
            className="mt-2 inline-flex min-h-11 items-center font-semibold underline"
          >
            Send a personal offer
          </Link>
        ) : null}
      </section>

      <section aria-labelledby="visits-heading">
        <h2 id="visits-heading" className="text-xl font-extrabold">
          Visits
        </h2>
        {visits.length === 0 ? <p className="mt-2">No visits yet.</p> : null}
        <ul className="mt-2 space-y-3">
          {visits.map((v) => {
            const summary = `${day.format(new Date(v.visitedAt))} at ${v.siteName} (${formatPence(v.totalPence)}, ${stampWord(v.stamps)})`;
            return (
              <li
                key={v.id}
                className={`rounded-2xl bg-white p-4 shadow-sm ${v.refundedAt ? "opacity-75" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">
                      {when.format(new Date(v.visitedAt))} · {v.siteName}
                    </p>
                    <p>
                      {formatPence(v.totalPence)}
                      {v.discountPence
                        ? ` − ${formatPence(v.discountPence)}`
                        : ""}{" "}
                      → paid {formatPence(v.paidPence)} ·{" "}
                      <strong>{stampWord(v.stamps)}</strong>
                    </p>
                    {v.redeemed.length ? (
                      <p className="text-sm">
                        Redeemed: {v.redeemed.join(", ")}
                      </p>
                    ) : null}
                    <p className="text-sm">
                      By {v.staffName}
                      {v.managerCodeUsed ? " · manager code used" : ""}
                    </p>
                    {v.refundedAt ? (
                      <p className="mt-1 text-sm font-bold text-emergency">
                        Refunded {day.format(new Date(v.refundedAt))}:{" "}
                        {v.refundReason}
                      </p>
                    ) : null}
                  </div>
                  <RefundVisit
                    visitId={v.id}
                    summary={summary}
                    refunded={Boolean(v.refundedAt)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="fix-heading" className="space-y-4">
        <h2 id="fix-heading" className="text-xl font-extrabold">
          Corrections
        </h2>
        <RemoveStamps patientId={patient.id} max={patient.stampsTotal} />
        <PaperTransfer patientId={patient.id} already={history.paperStamps} />
      </section>

      {changes.length ? (
        <section aria-labelledby="changes-heading">
          <h2 id="changes-heading" className="text-xl font-extrabold">
            Stamp changes
          </h2>
          <ul className="mt-2 space-y-2">
            {changes.map((c) => (
              <li key={c.id} className="rounded-xl bg-white px-4 py-3">
                <p className="font-bold">
                  {changeLabel[c.kind]}: {c.stamps > 0 ? "+" : "−"}
                  {stampWord(Math.abs(c.stamps))}
                </p>
                <p className="text-sm">
                  {when.format(new Date(c.createdAt))} · {c.siteName} ·{" "}
                  {c.staffName}
                  {c.managerCodeUsed ? " · manager code used" : ""}
                </p>
                <p className="text-sm">Reason: {c.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {rewards.length ? (
        <section aria-labelledby="rewards-heading">
          <h2 id="rewards-heading" className="text-xl font-extrabold">
            £50 rewards
          </h2>
          <ul className="mt-2 space-y-2">
            {rewards.map((r) => (
              <li key={r.id} className="rounded-xl bg-white px-4 py-3">
                <p className="font-bold">
                  Card {r.cardNumber}: {formatPence(r.valuePence)} ·{" "}
                  {rewardLabel[r.status]}
                </p>
                <p className="text-sm">
                  Issued {day.format(new Date(r.issuedAt))}
                  {r.status === "ready" || r.status === "expired"
                    ? ` · use by ${day.format(new Date(r.expiresAt))}`
                    : ""}
                </p>
                {r.note &&
                (r.status === "withdrawn" || r.status === "absorbed") ? (
                  <p className="text-sm">{r.note}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
