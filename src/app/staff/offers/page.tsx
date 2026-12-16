import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireStaffAndSite } from "@/lib/auth/staff";
import { formatPence } from "@/lib/money";
import { OFFER_LISTS } from "@/lib/offers";
import {
  getOfferCandidates,
  getOfferTemplates,
  getRecentBatches,
} from "@/lib/offers-data";
import { OfferList } from "./OfferList";

export const metadata: Metadata = {
  title: "Send offers | Dermaskin Reception",
};

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});

export default function OffersPage() {
  return (
    <main>
      <h1 className="text-2xl font-extrabold">Send offers</h1>
      <p className="text-base">
        Sending takes two steps: tick each patient who should get the offer,
        then check the summary and confirm. Nobody is ticked to start with, and
        nothing is sent until you confirm. Offers appear in the patient&apos;s
        app; they activate them there and show their QR code to use them.
      </p>
      <Suspense fallback={<p className="mt-4">Building the lists…</p>}>
        <Lists />
      </Suspense>
    </main>
  );
}

async function Lists() {
  const { staff } = await requireStaffAndSite();
  // Only the manager sends offers (owner's decision, 2026-12-16).
  if (staff.role !== "manager") redirect("/staff");
  const [templates, batches, ...lists] = await Promise.all([
    getOfferTemplates(),
    getRecentBatches(),
    ...OFFER_LISTS.map((l) => getOfferCandidates(l.key)),
  ]);

  return (
    <>
      <p className="mt-2">
        <Link
          href="/staff/offers/settings"
          className="inline-flex min-h-11 items-center font-semibold underline"
        >
          Offer settings (names, amounts, days)
        </Link>
        <Link
          href="/staff/offers/personal"
          className="ml-6 inline-flex min-h-11 items-center font-semibold underline"
        >
          Personal offer for one patient
        </Link>
      </p>
      <div className="mt-4 space-y-5">
        {OFFER_LISTS.map((l, i) => {
          const t = templates.find((x) => x.key === l.key);
          if (!t) return null;
          const { patients, optedOut } = lists[i];
          return (
            <section
              key={l.key}
              className="rounded-2xl bg-white p-4 shadow-sm"
              aria-labelledby={`h-${l.key}`}
            >
              <h2 id={`h-${l.key}`} className="text-xl font-extrabold">
                {t.name}: {formatPence(t.valuePence)} off
              </h2>
              <p className="text-sm">{l.who}</p>
              <p className="mt-2 rounded-xl bg-tint px-3 py-2 text-sm">
                &ldquo;{t.message}&rdquo;
              </p>
              <p className="mt-2 text-sm">
                Activate within {t.activateDays} days, then {t.useDays} days to
                use it. <strong>{patients.length}</strong> to send · {optedOut}{" "}
                opted out (not included).
              </p>
              <div className="mt-3">
                <OfferList
                  template={l.key}
                  title={t.name}
                  amount={formatPence(t.valuePence)}
                  patients={patients}
                  detail={
                    l.key === "birthday"
                      ? "birthday"
                      : l.key === "winback"
                        ? "lastVisit"
                        : "none"
                  }
                />
              </div>
            </section>
          );
        })}
      </div>

      {batches.length ? (
        <section className="mt-8" aria-labelledby="sent-heading">
          <h2 id="sent-heading" className="text-xl font-extrabold">
            Recently sent
          </h2>
          <ul className="mt-2 space-y-2">
            {batches.map((b) => (
              <li key={b.id} className="rounded-xl bg-white px-4 py-3">
                <span className="font-bold">{b.name}</span> to {b.count} ·{" "}
                {day.format(new Date(b.approvedAt))} by {b.approvedBy}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
