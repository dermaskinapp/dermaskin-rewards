import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireStaffAndSite } from "@/lib/auth/staff";
import { getPatientRow, searchPatients } from "@/lib/staff-data";
import { PersonalOfferForm } from "./PersonalOfferForm";

export const metadata: Metadata = {
  title: "Personal offer | Dermaskin Reception",
};

const inputClass =
  "min-h-12 w-full rounded-xl border border-navy/25 bg-white px-4 text-base outline-none focus:ring-2 focus:ring-navy";

// Manager only: a one-off £ offer for one chosen patient (e.g. friends and
// family, or a thank-you to someone who refers a lot). The visit it is used on
// earns no stamps.
export default function PersonalOfferPage({
  searchParams,
}: PageProps<"/staff/offers/personal">) {
  return (
    <main>
      <p>
        <Link
          href="/staff/offers"
          className="inline-flex min-h-11 items-center font-semibold underline"
        >
          ← Offers
        </Link>
      </p>
      <h1 className="text-2xl font-extrabold">Personal offer</h1>
      <p className="max-w-xl text-base">
        A one-off £ offer for one patient, such as friends and family or a
        thank-you. It appears only in their app, and{" "}
        <strong>the visit it is used on earns no stamps</strong>.
      </p>
      <Suspense fallback={<p className="mt-4">Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/staff/offers/personal">["searchParams"];
}) {
  const { staff } = await requireStaffAndSite();
  if (staff.role !== "manager") redirect("/staff");
  const params = await searchParams;
  const patientId = typeof params.patient === "string" ? params.patient : "";
  const q = typeof params.q === "string" ? params.q.trim() : "";

  if (patientId) {
    const patient = await getPatientRow(patientId);
    if (patient) {
      return (
        <div className="mt-4 max-w-xl">
          <p className="rounded-xl bg-white px-4 py-3 shadow-sm">
            For <strong>{patient.fullName}</strong> · {patient.mobile} ·{" "}
            {patient.memberCode}{" "}
            <Link
              href="/staff/offers/personal"
              className="ml-2 font-semibold underline"
            >
              Change
            </Link>
          </p>
          <PersonalOfferForm
            patient={{
              id: patient.id,
              fullName: patient.fullName,
              mobile: patient.mobile,
            }}
          />
        </div>
      );
    }
  }

  const results = q.length >= 2 ? await searchPatients(q) : [];
  return (
    <section className="mt-4 max-w-xl" aria-labelledby="who">
      <h2 id="who" className="text-lg font-bold">
        Who is it for?
      </h2>
      <form action="/staff/offers/personal" className="mt-2 flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Name, mobile or member code"
          aria-label="Find a patient"
          className={inputClass}
        />
        <button
          type="submit"
          className="min-h-12 rounded-xl bg-navy px-5 font-bold text-white"
        >
          Search
        </button>
      </form>
      {q.length >= 2 ? (
        results.length ? (
          <ul className="mt-3 space-y-2">
            {results.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/staff/offers/personal?patient=${p.id}`}
                  className="flex min-h-12 items-center justify-between rounded-xl bg-white px-4 py-2 shadow-sm"
                >
                  <span>
                    <span className="font-bold">{p.fullName}</span>{" "}
                    <span className="text-sm">{p.mobile}</span>
                  </span>
                  <span aria-hidden>›</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">No patients found.</p>
        )
      ) : q ? (
        <p className="mt-3">
          Type at least 2 letters, a mobile number or a member code.
        </p>
      ) : null}
    </section>
  );
}
