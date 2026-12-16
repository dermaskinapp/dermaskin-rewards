import type { Metadata } from "next";
import { Suspense } from "react";
import { getStaffSite, listSites, requireStaff } from "@/lib/auth/staff";
import { SitePicker } from "./SitePicker";

export const metadata: Metadata = {
  title: "Choose site | Dermaskin Reception",
};

export default function SitePage() {
  return (
    <main>
      <h1 className="text-2xl font-extrabold">Which site are you at?</h1>
      <p className="mt-1 text-base">
        This device will remember it. Every visit is logged with the site.
      </p>
      <Suspense fallback={null}>
        <SiteButtons />
      </Suspense>
    </main>
  );
}

async function SiteButtons() {
  await requireStaff();
  const [sites, current] = await Promise.all([listSites(), getStaffSite()]);
  return <SitePicker sites={sites} current={current?.slug ?? null} />;
}
