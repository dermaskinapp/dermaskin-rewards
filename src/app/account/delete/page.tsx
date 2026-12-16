import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PatientHeader } from "@/components/PatientHeader";
import { getCurrentPatient } from "@/lib/auth/patient";
import { DeleteForm } from "./DeleteForm";

export const metadata: Metadata = {
  title: "Delete my account | Dermaskin Rewards",
};

export default function DeleteAccountPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-6">
      <PatientHeader />
      <h1 className="text-2xl font-extrabold">Delete my account</h1>
      <Suspense fallback={null}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const patient = await getCurrentPatient();
  if (!patient) redirect("/sign-in");
  return (
    <>
      <p className="mt-3 text-base">
        This permanently deletes your Dermaskin Rewards account and its details:
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
        <li>
          your stamps (
          <strong>{patient.stampsTotal % 10} on your current card</strong>),
          rewards, offers and vouchers, which can&apos;t be used or brought back
          afterwards;
        </li>
        <li>your visit history in this app and your invite link.</li>
      </ul>
      <p className="mt-3 text-sm">
        This doesn&apos;t affect your treatment records at the clinic. See our{" "}
        <a href="https://dermaskin.co.uk/privacy-policy/" className="underline">
          privacy policy
        </a>
        .
      </p>
      <DeleteForm />
      <Link
        href="/card"
        className="mt-4 flex min-h-12 items-center justify-center font-semibold underline"
      >
        Keep my account
      </Link>
    </>
  );
}
