"use client";

import { useActionState, useState } from "react";
import { sendOffers, type SendState } from "@/app/actions/offers";
import { Notice } from "@/components/ui";
import type { Candidate } from "@/lib/offers-data";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

/** The list for one offer: everyone ticked to start with; untick to leave out. */
export function OfferList({
  template,
  title,
  patients,
  detail,
}: {
  template: string;
  title: string;
  patients: Candidate[];
  detail: "birthday" | "lastVisit" | "none";
}) {
  const [unticked, setUnticked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<SendState, FormData>(async (prev, formData) => {
    const result = await sendOffers(prev, formData);
    if (!result.error) setUnticked([]);
    return result;
  }, {});
  const chosen = patients.filter((p) => !unticked.includes(p.id));

  return (
    <form action={action}>
      <input type="hidden" name="template" value={template} />
      {state.error ? <Notice tone="error">{state.error}</Notice> : null}
      {state.sent !== undefined ? (
        <Notice>
          Sent to {state.sent} {state.sent === 1 ? "patient" : "patients"}
          {state.skipped ? ` (${state.skipped} no longer qualified and were skipped)` : ""}. It is now in their app.
        </Notice>
      ) : null}
      {patients.length === 0 ? (
        <p className="text-base">Nobody to send to right now.</p>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="min-h-11 font-semibold underline"
          >
            {open ? "Hide the list" : `Check the list (${patients.length})`}
          </button>
          {open ? (
            <div className="mt-2">
              <div className="flex gap-4 text-sm">
                <button type="button" className="min-h-11 underline" onClick={() => setUnticked([])}>
                  Tick all
                </button>
                <button type="button" className="min-h-11 underline" onClick={() => setUnticked(patients.map((p) => p.id))}>
                  Untick all
                </button>
              </div>
              <ul className="max-h-96 space-y-1 overflow-y-auto rounded-xl border border-navy/15 bg-white p-2">
                {patients.map((p) => (
                  <li key={p.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-2">
                      <input
                        type="checkbox"
                        checked={!unticked.includes(p.id)}
                        onChange={(e) =>
                          setUnticked((u) => (e.target.checked ? u.filter((x) => x !== p.id) : [...u, p.id]))
                        }
                        className="h-5 w-5 shrink-0 accent-navy"
                      />
                      <span className="flex-1">
                        <span className="font-semibold">{p.fullName}</span>{" "}
                        <span className="text-sm">
                          {p.mobile}
                          {detail === "birthday" ? ` · birthday ${day.format(new Date(p.dateOfBirth)).replace(/ \d{4}$/, "")}` : ""}
                          {detail === "lastVisit" && p.lastVisitAt ? ` · last visit ${day.format(new Date(p.lastVisitAt))}` : ""}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {chosen.map((p) => (
            <input key={p.id} type="hidden" name="patient" value={p.id} />
          ))}
          <button
            type="submit"
            disabled={pending || chosen.length === 0}
            className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-navy px-5 font-bold text-white disabled:opacity-60"
          >
            {pending ? "Sending…" : `Approve and send "${title}" to ${chosen.length}`}
          </button>
        </>
      )}
    </form>
  );
}
