import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PatientHeader } from "@/components/PatientHeader";
import { PatientTabs } from "@/components/PatientTabs";
import { getCurrentPatient } from "@/lib/auth/patient";
import { formatPence } from "@/lib/money";
import { groupOffers, type OfferState } from "@/lib/offers";
import { getMyOffers } from "@/lib/offers-data";
import { ActivateButton } from "./ActivateButton";

export const metadata: Metadata = { title: "Offers | Dermaskin Rewards" };

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/London",
});

const pastLabel: Record<OfferState, string> = {
  available: "",
  active: "",
  used: "Used",
  lapsed: "Not activated in time",
  expired: "Expired",
  withdrawn: "Withdrawn",
};

export default function OffersPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-24">
      <PatientHeader />
      <h1 className="text-2xl font-extrabold">Your offers</h1>
      <Suspense fallback={<p className="mt-4">Loading your offers…</p>}>
        <Offers />
      </Suspense>
    </main>
  );
}

async function Offers() {
  const patient = await getCurrentPatient();
  if (!patient) redirect("/sign-in");
  const { available, active, past } = groupOffers(
    await getMyOffers(patient.id),
  );

  return (
    <>
      <section className="mt-6" aria-labelledby="available-heading">
        <h2 id="available-heading" className="text-lg font-bold">
          Waiting for you
        </h2>
        {available.length === 0 ? (
          <p className="mt-1 text-base">
            No new offers right now.
            {patient.marketingOptIn
              ? ""
              : " You'll only get offers if you choose to receive them (see your card)."}
          </p>
        ) : (
          <ul className="mt-2 space-y-3">
            {available.map((o) => (
              <li key={o.id} className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-lg font-bold">{o.name}</span>
                  <span className="text-2xl font-extrabold">
                    {formatPence(o.valuePence)} off
                  </span>
                </p>
                <p className="mt-1 text-base">{o.message}</p>
                <p className="mt-2 text-sm font-semibold">
                  Activate by {date.format(new Date(o.activateBy))}
                </p>
                {o.noStamps ? (
                  <p className="mt-1 text-sm">
                    No stamps are given on the visit you use this offer.
                  </p>
                ) : null}
                <ActivateButton offerId={o.id} name={o.name} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8" aria-labelledby="active-heading">
        <h2 id="active-heading" className="text-lg font-bold">
          Active: ready to use
        </h2>
        {active.length === 0 ? (
          <p className="mt-1 text-base">None at the moment.</p>
        ) : (
          <>
            <ul className="mt-2 space-y-3">
              {active.map((o) => (
                <li key={o.id} className="rounded-2xl bg-white p-4 shadow-sm">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="text-lg font-bold">{o.name}</span>
                    <span className="text-2xl font-extrabold">
                      {formatPence(o.valuePence)} off
                    </span>
                  </p>
                  <p className="mt-2 text-sm font-semibold">
                    Use by {date.format(new Date(o.useBy!))}
                  </p>
                  {o.noStamps ? (
                    <p className="mt-1 text-sm">
                      No stamps are given on the visit you use this offer.
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
            <Link
              href="/card/qr"
              className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-navy font-bold"
            >
              Show my QR code at reception
            </Link>
          </>
        )}
      </section>

      {past.length ? (
        <section className="mt-8" aria-labelledby="past-heading">
          <h2 id="past-heading" className="text-lg font-bold">
            Recent
          </h2>
          <ul className="mt-2 space-y-2">
            {past.map((o) => (
              <li
                key={o.id}
                className="flex justify-between gap-3 rounded-xl bg-white/60 px-4 py-3 text-base"
              >
                <span>
                  {o.name} ({formatPence(o.valuePence)})
                </span>
                <span className="text-sm">
                  {pastLabel[o.state]} {date.format(new Date(o.endedAt))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <PatientTabs current="/offers" badge={available.length} />
    </>
  );
}
