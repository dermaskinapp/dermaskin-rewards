import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EMERGENCY, isNightUK } from "@/content/emergency";
import { telHref } from "@/lib/phone";
import { getContactGroups } from "@/lib/sites";

export const metadata: Metadata = { title: "Emergency | Dermaskin Rewards" };

// Open to everyone, signed in or not.
export default function EmergencyPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-6">
      <p>
        <Link
          href="/contact"
          className="inline-flex min-h-11 items-center font-semibold underline"
        >
          ← Contact us
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-extrabold text-emergency">
        {EMERGENCY.title}
      </h1>
      <p className="mt-2 text-lg">{EMERGENCY.intro}</p>
      <Suspense fallback={null}>
        <Emergency />
      </Suspense>
    </main>
  );
}

async function Emergency() {
  await connection(); // the night message depends on the time right now
  const number =
    (await getContactGroups()).find((g) => g.emergency)?.emergency ??
    "07465 419942";
  const night = isNightUK();
  return (
    <>
      <a
        href={telHref(number)}
        className="mt-6 flex min-h-24 w-full flex-col items-center justify-center rounded-2xl bg-emergency px-5 py-4 text-white shadow-md"
      >
        <span className="text-xl font-bold">{EMERGENCY.callLabel}</span>
        <span className="mt-1 text-3xl font-extrabold tracking-wide">
          {number}
        </span>
      </a>
      {night ? (
        <p
          className="mt-6 rounded-xl border-2 border-emergency bg-white p-4 text-lg font-bold"
          data-testid="night-message"
        >
          {EMERGENCY.night}
        </p>
      ) : null}
      <p
        className="mt-6 rounded-xl bg-emergency/10 p-4 text-lg font-bold text-emergency"
        role="note"
      >
        {EMERGENCY.always}
      </p>
    </>
  );
}
