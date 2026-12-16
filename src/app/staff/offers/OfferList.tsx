"use client";

import { useActionState, useState } from "react";
import { sendOffers, type SendState } from "@/app/actions/offers";
import { Notice } from "@/components/ui";
import type { Candidate } from "@/lib/offers-data";

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});

const plural = (n: number) => `${n} ${n === 1 ? "patient" : "patients"}`;

/**
 * Sending an offer takes two deliberate steps (owner's decision, 2026-12-16):
 *   1. Tick each patient who should get it. Nobody is ticked to start with.
 *   2. Check the summary (offer, amount, every name) and confirm.
 */
export function OfferList({
  template,
  title,
  amount,
  patients,
  detail,
}: {
  template: string;
  title: string;
  amount: string;
  patients: Candidate[];
  detail: "birthday" | "lastVisit" | "none";
}) {
  const [ticked, setTicked] = useState<string[]>([]);
  const [step, setStep] = useState<1 | 2>(1);
  const [state, action, pending] = useActionState<SendState, FormData>(
    async (prev, formData) => {
      const result = await sendOffers(prev, formData);
      if (!result.error) setTicked([]);
      setStep(1);
      return result;
    },
    {},
  );
  const chosen = patients.filter((p) => ticked.includes(p.id));

  const notices = (
    <>
      {state.error ? <Notice tone="error">{state.error}</Notice> : null}
      {state.sent !== undefined ? (
        <Notice>
          Sent to {plural(state.sent)}
          {state.skipped
            ? ` (${state.skipped} no longer qualified and were skipped)`
            : ""}
          . It is now in their app.
        </Notice>
      ) : null}
    </>
  );

  if (patients.length === 0) {
    return (
      <>
        {notices}
        <p className="text-base">Nobody to send to right now.</p>
      </>
    );
  }

  if (step === 2 && chosen.length > 0) {
    return (
      <form
        action={action}
        className="rounded-xl border-2 border-navy bg-tint p-4"
        aria-label="Check and confirm"
      >
        <input type="hidden" name="template" value={template} />
        <input type="hidden" name="confirmed" value={chosen.length} />
        {chosen.map((p) => (
          <input key={p.id} type="hidden" name="patient" value={p.id} />
        ))}
        <p className="text-sm font-semibold uppercase tracking-wide">
          Step 2 of 2: check and confirm
        </p>
        <p className="mt-1 text-lg">
          You are about to send <strong>{title}</strong> ({amount} off) to{" "}
          <strong>{plural(chosen.length)}</strong>:
        </p>
        <ul className="mt-2 max-h-72 list-disc overflow-y-auto pl-6 text-base">
          {chosen.map((p) => (
            <li key={p.id}>{p.fullName}</li>
          ))}
        </ul>
        <p className="mt-2 text-sm">
          It appears in their app straight away and can&apos;t be unsent.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button
            type="submit"
            disabled={pending}
            className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-navy px-5 font-bold text-white disabled:opacity-60"
          >
            {pending ? "Sending…" : `Confirm: send to ${plural(chosen.length)}`}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setStep(1)}
            className="min-h-12 rounded-xl px-4 font-semibold underline"
          >
            Back to the list
          </button>
        </div>
      </form>
    );
  }

  return (
    <div>
      {notices}
      <p className="text-sm font-semibold uppercase tracking-wide">
        Step 1 of 2: tick who should get it
      </p>
      <div className="flex gap-4 text-sm">
        <button
          type="button"
          className="min-h-11 underline"
          onClick={() => setTicked(patients.map((p) => p.id))}
        >
          Tick all {patients.length}
        </button>
        <button
          type="button"
          className="min-h-11 underline"
          onClick={() => setTicked([])}
        >
          Untick all
        </button>
      </div>
      <ul
        className="max-h-96 space-y-1 overflow-y-auto rounded-xl border border-navy/15 bg-white p-2"
        aria-label={`Patients for ${title}`}
      >
        {patients.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-2">
              <input
                type="checkbox"
                checked={ticked.includes(p.id)}
                onChange={(e) =>
                  setTicked((t) =>
                    e.target.checked
                      ? [...t, p.id]
                      : t.filter((x) => x !== p.id),
                  )
                }
                className="h-5 w-5 shrink-0 accent-navy"
              />
              <span className="flex-1">
                <span className="font-semibold">{p.fullName}</span>{" "}
                <span className="text-sm">
                  {p.mobile}
                  {detail === "birthday"
                    ? ` · birthday ${day.format(new Date(p.dateOfBirth)).replace(/ \d{4}$/, "")}`
                    : ""}
                  {detail === "lastVisit" && p.lastVisitAt
                    ? ` · last visit ${day.format(new Date(p.lastVisitAt))}`
                    : ""}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={chosen.length === 0}
        onClick={() => setStep(2)}
        className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-navy px-5 font-bold text-white disabled:opacity-60"
      >
        {chosen.length === 0
          ? "Tick at least one patient"
          : `Next: check ${plural(chosen.length)}`}
      </button>
    </div>
  );
}
