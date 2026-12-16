"use client";

import Link from "next/link";
import { useActionState } from "react";
import { findPatients, type SearchState } from "@/app/actions/staff";
import { PrimaryButton } from "@/components/ui";

export function PatientSearch() {
  const [state, action, pending] = useActionState<SearchState, FormData>(
    findPatients,
    {},
  );
  return (
    <>
      <form action={action} className="mt-3 flex gap-2" role="search">
        <label htmlFor="q" className="sr-only">
          Name, mobile or member code
        </label>
        <input
          id="q"
          name="q"
          defaultValue={state.query}
          placeholder="Name, mobile or member code"
          autoComplete="off"
          className="min-h-12 flex-1 rounded-xl border border-navy/25 bg-white px-4 text-base outline-none focus:ring-2 focus:ring-navy"
        />
        <PrimaryButton type="submit" disabled={pending} className="!w-auto">
          {pending ? "…" : "Search"}
        </PrimaryButton>
      </form>
      {state.message ? <p className="mt-3 text-base">{state.message}</p> : null}
      {state.results?.length ? (
        <ul className="mt-3 divide-y divide-navy/10 rounded-2xl bg-white">
          {state.results.map((p) => (
            <li key={p.id}>
              <Link
                href={`/staff/patient/${p.id}`}
                className="flex min-h-14 items-center justify-between gap-3 px-4 py-2"
              >
                <span>
                  <span className="block font-bold">{p.fullName}</span>
                  <span className="block text-sm">
                    {p.mobile} · {p.memberCode}
                  </span>
                </span>
                <span className="text-sm whitespace-nowrap">
                  {p.stampsTotal % 10}/10
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
