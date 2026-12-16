import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions/auth";
import { Butterfly } from "@/components/Butterfly";
import { InstallHint } from "@/components/InstallHint";
import { PatientHeader } from "@/components/PatientHeader";
import { PatientTabs } from "@/components/PatientTabs";
import { getCurrentPatient } from "@/lib/auth/patient";
import { cardProgress, STAMPS_PER_CARD } from "@/lib/card";
import { formatPence } from "@/lib/money";
import { groupOffers } from "@/lib/offers";
import { getMyOffers } from "@/lib/offers-data";
import { getReadyToUse } from "@/lib/patient-data";
import { OptInToggle } from "./OptInToggle";

export const metadata: Metadata = { title: "My card | Dermaskin Rewards" };

export default function CardPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-6 pb-24">
      <PatientHeader />
      <Suspense fallback={<p className="text-center">Loading your card…</p>}>
        <Card />
      </Suspense>
    </main>
  );
}

const ukDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/London",
});

async function Card() {
  const patient = await getCurrentPatient();
  if (!patient) redirect("/sign-in");
  const { onCard, toGo } = cardProgress(patient.stampsTotal);
  const [ready, offers] = await Promise.all([
    getReadyToUse(patient.id),
    getMyOffers(patient.id),
  ]);
  const waiting = groupOffers(offers).available.length;

  return (
    <>
      <h1 className="text-2xl font-extrabold">Hello {patient.firstName}</h1>

      <section
        className="mt-6 rounded-2xl bg-white p-5 shadow-sm"
        aria-labelledby="card-heading"
      >
        <h2 id="card-heading" className="text-lg font-bold">
          Your stamp card
        </h2>
        <ol
          className="mt-4 grid grid-cols-5 gap-3"
          aria-label={`${onCard} of ${STAMPS_PER_CARD} stamps`}
        >
          {Array.from({ length: STAMPS_PER_CARD }, (_, i) => (
            <li
              key={i}
              className={`flex aspect-square items-center justify-center rounded-full border-2 ${
                i < onCard
                  ? "border-sage bg-tint"
                  : "border-dashed border-navy/20"
              }`}
            >
              {i < onCard ? (
                <Butterfly size={30} className="text-sage" />
              ) : null}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-center text-base font-semibold">
          {toGo} more {toGo === 1 ? "stamp" : "stamps"} to £50 off
        </p>
      </section>

      <Link
        href="/card/qr"
        className="mt-6 flex min-h-14 w-full items-center justify-center rounded-xl bg-navy px-5 text-lg font-bold text-white"
      >
        Show my QR code
      </Link>

      {waiting ? (
        <Link
          href="/offers"
          className="mt-4 flex min-h-12 items-center justify-between rounded-xl bg-tint px-4 font-bold"
        >
          <span>
            You have {waiting} {waiting === 1 ? "offer" : "offers"} to activate
          </span>
          <span aria-hidden>→</span>
        </Link>
      ) : null}

      <section className="mt-6" aria-labelledby="ready-heading">
        <h2 id="ready-heading" className="text-lg font-bold">
          Ready to use
        </h2>
        {ready.length === 0 ? (
          <p className="mt-1 text-base">
            Nothing yet. Your £50 reward appears here when your card is full.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {ready.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 rounded-xl bg-white p-4 shadow-sm"
              >
                <span className="text-2xl font-extrabold">
                  {formatPence(item.valuePence)}
                </span>
                <span className="flex-1">
                  <span className="block font-bold">{item.title}</span>
                  <span className="block text-sm">
                    Use by {ukDate.format(new Date(item.useBy))}
                  </span>
                  <span className="block text-sm">{item.note}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {ready.length ? (
          <p className="mt-2 text-sm">
            Show your QR code at reception and we&apos;ll take it off your bill.
          </p>
        ) : null}
      </section>

      <dl className="mt-6 space-y-2 text-base">
        <div className="flex justify-between">
          <dt>Member code</dt>
          <dd className="font-mono font-bold tracking-wider">
            {patient.memberCode}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt>Last visit</dt>
          <dd>
            {patient.lastVisitAt
              ? ukDate.format(new Date(patient.lastVisitAt))
              : "Not yet"}
          </dd>
        </div>
      </dl>

      <Link
        href="/refer"
        className="mt-6 flex min-h-12 items-center justify-between rounded-xl bg-tint px-4 font-bold"
      >
        <span>Give £20, get £20: invite a friend</span>
        <span aria-hidden>→</span>
      </Link>

      <InstallHint />

      <OptInToggle optIn={patient.marketingOptIn} />

      <PatientTabs current="/card" badge={waiting} />

      <p className="mt-6 text-center">
        <Link
          href="/account/delete"
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          Delete my account
        </Link>
      </p>

      <form action={signOut} className="mt-2">
        <button
          type="submit"
          className="min-h-12 w-full text-base font-semibold underline"
        >
          Sign out
        </button>
      </form>
    </>
  );
}
