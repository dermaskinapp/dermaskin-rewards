import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireStaffAndSite } from "@/lib/auth/staff";
import { getVisitContext } from "@/lib/staff-data";
import { VisitForm } from "./VisitForm";

export const metadata: Metadata = { title: "Visit | Dermaskin Reception" };

export default function VisitPage({
  params,
}: PageProps<"/staff/patient/[id]">) {
  return (
    <Suspense fallback={<p>Loading patient…</p>}>
      <VisitContent params={params} />
    </Suspense>
  );
}

async function VisitContent({
  params,
}: {
  params: PageProps<"/staff/patient/[id]">["params"];
}) {
  const { id } = await params;
  const { site } = await requireStaffAndSite();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const context = await getVisitContext(id);
  if (!context) notFound();
  return <VisitForm context={context} siteName={site.name} />;
}
