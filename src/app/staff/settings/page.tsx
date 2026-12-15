import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireManager } from "@/lib/auth/staff";
import { ManagerCodeForm } from "./ManagerCodeForm";

export const metadata: Metadata = { title: "Settings | Dermaskin Reception" };

export default function SettingsPage() {
  return (
    <main>
      <h1 className="text-2xl font-extrabold">Settings</h1>
      <Suspense fallback={null}>
        <ManagerOnly />
      </Suspense>
    </main>
  );
}

async function ManagerOnly() {
  await requireManager();
  return (
    <>
      <ul className="mt-4 space-y-2">
        <li>
          <Link
            href="/staff/team"
            className="flex min-h-12 max-w-md items-center justify-between rounded-xl bg-white px-4 font-bold shadow-sm"
          >
            Staff and sites <span aria-hidden>›</span>
          </Link>
        </li>
        <li>
          <Link
            href="/staff/offers/settings"
            className="flex min-h-12 max-w-md items-center justify-between rounded-xl bg-white px-4 font-bold shadow-sm"
          >
            Offer settings <span aria-hidden>›</span>
          </Link>
        </li>
        <li>
          <Link
            href="/install"
            className="flex min-h-12 max-w-md items-center justify-between rounded-xl bg-white px-4 font-bold shadow-sm"
          >
            Install link and QR code <span aria-hidden>›</span>
          </Link>
        </li>
      </ul>
      <section className="mt-5 max-w-md rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">Manager code</h2>
        <p className="mt-1 text-base">
          Reception needs this for more than 5 stamps in one visit and for paper
          card transfers over 5. Share it only with people who should approve
          those. It is stored scrambled; nobody can read it back.
        </p>
        <ManagerCodeForm />
      </section>
    </>
  );
}
