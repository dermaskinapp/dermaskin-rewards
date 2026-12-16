import type { Metadata } from "next";
import { Suspense } from "react";
import { getStaffSite, listSites, requireStaff } from "@/lib/auth/staff";
import { SitePicker } from "./site/SitePicker";
import { PatientSearch } from "./PatientSearch";
import { Scanner } from "./Scanner";

export const metadata: Metadata = { title: "Reception | Dermaskin Rewards" };

export default function StaffHome() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <StaffHomeContent />
    </Suspense>
  );
}

async function StaffHomeContent() {
  await requireStaff();
  const site = await getStaffSite();
  // No site chosen on this device yet: ask here (no redirect, so the browser
  // never remembers a detour away from this screen).
  if (!site) {
    return (
      <main>
        <h1 className="text-2xl font-extrabold">Which site are you at?</h1>
        <p className="mt-1 text-base">
          This device will remember it. Every visit is logged with the site.
        </p>
        <SitePicker sites={await listSites()} current={null} />
      </main>
    );
  }
  return (
    <main>
      <h1 className="sr-only">Reception at {site.name}</h1>
      <section aria-labelledby="scan-heading">
        <h2 id="scan-heading" className="text-xl font-extrabold">
          Scan the patient&apos;s QR code
        </h2>
        <Scanner />
      </section>
      <section aria-labelledby="search-heading" className="mt-8">
        <h2 id="search-heading" className="text-xl font-extrabold">
          Or search
        </h2>
        <PatientSearch />
      </section>
    </main>
  );
}
