import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireManager } from "@/lib/auth/staff";
import { OFFER_LISTS } from "@/lib/offers";
import { getOfferTemplates } from "@/lib/offers-data";
import { TemplateForm } from "./TemplateForm";

export const metadata: Metadata = {
  title: "Offer settings | Dermaskin Reception",
};

export default function OfferSettingsPage() {
  return (
    <main>
      <p>
        <Link
          href="/staff/offers"
          className="inline-flex min-h-11 items-center font-semibold underline"
        >
          ← Send offers
        </Link>
      </p>
      <h1 className="text-2xl font-extrabold">Offer settings</h1>
      <p className="text-base">
        Keep offers treatment-neutral: never name or imply Botox or any
        prescription-only medicine (CAP Code 12.12).
      </p>
      <Suspense fallback={<p className="mt-4">Loading…</p>}>
        <Templates />
      </Suspense>
    </main>
  );
}

async function Templates() {
  await requireManager();
  const templates = await getOfferTemplates();
  return (
    <div className="mt-4 space-y-5">
      {OFFER_LISTS.map((l) => {
        const t = templates.find((x) => x.key === l.key);
        return t ? <TemplateForm key={t.key} template={t} who={l.who} /> : null;
      })}
    </div>
  );
}
