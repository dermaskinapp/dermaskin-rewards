"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { sendPersonalOffer, type PersonalState } from "@/app/actions/offers";
import { Notice } from "@/components/ui";
import { formatPence } from "@/lib/money";
import { offerWordingProblem } from "@/lib/offers";
import { parsePounds } from "@/lib/visit";

const inputClass =
  "mt-1 min-h-12 w-full rounded-xl border border-navy/25 bg-white px-4 text-base outline-none focus:ring-2 focus:ring-navy";

/** Step 1: write the offer. Step 2: check the summary and confirm. */
export function PersonalOfferForm({
  patient,
}: {
  patient: { id: string; fullName: string; mobile: string };
}) {
  const [name, setName] = useState("Friends and family");
  const [message, setMessage] = useState(
    "A special thank-you from everyone at Dermaskin.",
  );
  const [amount, setAmount] = useState("");
  const [activateDays, setActivateDays] = useState("30");
  const [useDays, setUseDays] = useState("90");
  const [step, setStep] = useState<1 | 2>(1);
  const [state, action, pending] = useActionState<PersonalState, FormData>(
    async (prev, formData) => {
      const result = await sendPersonalOffer(prev, formData);
      setStep(1);
      return result;
    },
    {},
  );

  if (state.sent) {
    return (
      <div className="mt-4">
        <Notice>
          Sent: {patient.fullName} can now see &ldquo;{name}&rdquo; in their
          app.
        </Notice>
        <p className="mt-3 flex gap-5">
          <Link
            href="/staff/offers"
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            Back to Offers
          </Link>
          <Link
            href="/staff/offers/personal"
            className="inline-flex min-h-11 items-center font-semibold underline"
          >
            Send another
          </Link>
        </p>
      </div>
    );
  }

  const pence = parsePounds(amount);
  const days = (v: string) =>
    /^\d{1,3}$/.test(v) && +v >= 1 && +v <= 365 ? +v : null;
  const bad = offerWordingProblem(`${name} ${message}`);
  const problems = [
    bad ? `The wording can't mention "${bad}".` : null,
    name.trim().length < 3
      ? "Give the offer a name (3 to 60 characters)."
      : null,
    message.trim().length < 10
      ? "Write a message for the patient (10 to 300 characters)."
      : null,
    pence === null || pence < 100 || pence > 50000
      ? "Enter an amount between £1 and £500."
      : null,
    days(activateDays) === null || days(useDays) === null
      ? "Days must be between 1 and 365."
      : null,
  ].filter((p): p is string => p !== null);

  if (step === 2 && problems.length === 0) {
    return (
      <form
        action={action}
        className="mt-4 rounded-xl border-2 border-navy bg-tint p-4"
        aria-label="Check and confirm"
      >
        <input type="hidden" name="patient" value={patient.id} />
        <input type="hidden" name="name" value={name.trim()} />
        <input type="hidden" name="message" value={message.trim()} />
        <input type="hidden" name="amount" value={amount} />
        <input type="hidden" name="activateDays" value={activateDays} />
        <input type="hidden" name="useDays" value={useDays} />
        <input type="hidden" name="confirmed" value="yes" />
        <p className="text-sm font-semibold uppercase tracking-wide">
          Step 2 of 2: check and confirm
        </p>
        <p className="mt-1 text-lg">
          You are about to send <strong>{name.trim()}</strong> (
          {formatPence(pence!)} off) to <strong>{patient.fullName}</strong> (
          {patient.mobile}) only.
        </p>
        <p className="mt-2 rounded-xl bg-white px-3 py-2">
          &ldquo;{message.trim()}&rdquo;
        </p>
        <ul className="mt-2 list-disc pl-6 text-base">
          <li>
            They activate it within {activateDays} days, then have {useDays}{" "}
            days to use it.
          </li>
          <li>The visit it is used on earns no stamps.</li>
          <li>
            It appears in their app straight away and can&apos;t be unsent.
          </li>
        </ul>
        {state.error ? <Notice tone="error">{state.error}</Notice> : null}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button
            type="submit"
            disabled={pending}
            className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-navy px-5 font-bold text-white disabled:opacity-60"
          >
            {pending ? "Sending…" : `Confirm: send to ${patient.fullName}`}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setStep(1)}
            className="min-h-12 rounded-xl px-4 font-semibold underline"
          >
            Back to edit
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-sm font-semibold uppercase tracking-wide">
        Step 1 of 2: write the offer
      </p>
      {state.error ? <Notice tone="error">{state.error}</Notice> : null}
      <label className="mt-3 block font-semibold">
        Name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          className={inputClass}
        />
      </label>
      <label className="mt-3 block font-semibold">
        Message the patient sees
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={300}
          rows={3}
          className={`${inputClass} py-2`}
        />
      </label>
      <label className="mt-3 block font-semibold">
        Amount off (£)
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="e.g. 30"
          className={inputClass}
        />
      </label>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block font-semibold">
          Days to activate
          <input
            value={activateDays}
            onChange={(e) => setActivateDays(e.target.value)}
            inputMode="numeric"
            className={inputClass}
          />
        </label>
        <label className="block font-semibold">
          Days to use
          <input
            value={useDays}
            onChange={(e) => setUseDays(e.target.value)}
            inputMode="numeric"
            className={inputClass}
          />
        </label>
      </div>
      {(amount || bad) && problems.length ? (
        <ul
          className="mt-3 space-y-1 text-base font-semibold text-emergency"
          role="alert"
        >
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        disabled={problems.length > 0}
        onClick={() => setStep(2)}
        className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-navy px-5 font-bold text-white disabled:opacity-60"
      >
        Next: check the offer
      </button>
    </div>
  );
}
