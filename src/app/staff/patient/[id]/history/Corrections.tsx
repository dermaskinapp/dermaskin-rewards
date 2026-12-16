"use client";

import { useActionState, useState } from "react";
import {
  refundVisit,
  removeStamps,
  transferPaperStamps,
  type CorrectionState,
} from "@/app/actions/staff";
import { Notice, PrimaryButton } from "@/components/ui";

const inputClass =
  "mt-1 min-h-12 w-full rounded-xl border border-navy/25 bg-white px-4 text-base outline-none focus:ring-2 focus:ring-navy";

function Result({ state }: { state: CorrectionState }) {
  if (state.error) return <Notice tone="error">{state.error}</Notice>;
  if (state.message) return <Notice>{state.message}</Notice>;
  return null;
}

function ReasonField({ id, placeholder }: { id: string; placeholder: string }) {
  return (
    <label htmlFor={id} className="mt-3 block font-semibold">
      Reason (required)
      <input
        id={id}
        name="reason"
        required
        minLength={3}
        maxLength={200}
        placeholder={placeholder}
        className={inputClass}
      />
    </label>
  );
}

/** "Refund" on one visit: asks for a reason, then confirms. */
// Stays in place once the visit is refunded, so the confirmation stays visible.
export function RefundVisit({
  visitId,
  summary,
  refunded,
}: {
  visitId: string;
  summary: string;
  refunded: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<CorrectionState, FormData>(
    refundVisit,
    {},
  );
  if (state.message)
    return (
      <div className="w-full">
        <Result state={state} />
      </div>
    );
  if (refunded) return null;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 rounded-xl border-2 border-emergency px-4 font-bold text-emergency"
      >
        Refund
      </button>
    );
  }
  return (
    <form action={action} className="mt-3 w-full rounded-xl bg-emergency/5 p-3">
      <input type="hidden" name="visitId" value={visitId} />
      <p className="font-semibold">Refund {summary}?</p>
      <p className="text-sm">
        Its stamps are removed. Any reward, offer or voucher used on that bill
        stays used. A £50 reward from a card that is no longer complete is
        withdrawn (or absorbed by the clinic if already used).
      </p>
      <ReasonField
        id={`reason-${visitId}`}
        placeholder="e.g. Treatment refunded"
      />
      <Result state={state} />
      <div className="mt-3 flex gap-3">
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 flex-1 rounded-xl bg-emergency px-4 font-bold text-white disabled:opacity-60"
        >
          {pending ? "Refunding…" : "Refund this visit"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-12 rounded-xl px-4 font-semibold underline"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function RemoveStamps({
  patientId,
  max,
}: {
  patientId: string;
  max: number;
}) {
  const [state, action, pending] = useActionState<CorrectionState, FormData>(
    removeStamps,
    {},
  );
  return (
    <form action={action} className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-lg font-bold">Remove stamps given by mistake</h2>
      <p className="text-sm">
        For a wrong amount on today&apos;s visit, refund that visit above and
        record it again instead.
      </p>
      <input type="hidden" name="patientId" value={patientId} />
      <label htmlFor="remove-stamps" className="mt-3 block font-semibold">
        Stamps to remove
        <input
          id="remove-stamps"
          name="stamps"
          type="number"
          inputMode="numeric"
          min={1}
          max={Math.max(max, 1)}
          required
          className={inputClass}
        />
      </label>
      <ReasonField
        id="remove-reason"
        placeholder="e.g. Stamped twice by mistake"
      />
      <div className="mt-3">
        <Result state={state} />
        <PrimaryButton type="submit" disabled={pending || max < 1}>
          {max < 1
            ? "No stamps to remove"
            : pending
              ? "Removing…"
              : "Remove stamps"}
        </PrimaryButton>
      </div>
    </form>
  );
}

export function PaperTransfer({
  patientId,
  already,
}: {
  patientId: string;
  already: number;
}) {
  const [count, setCount] = useState("");
  const [state, action, pending] = useActionState<CorrectionState, FormData>(
    async (prev, formData) => {
      const result = await transferPaperStamps(prev, formData);
      if (result.message) setCount(""); // saved: clear it so it can't be added twice
      return result;
    },
    {},
  );
  const needsCode = Number(count) > 5;
  return (
    <form action={action} className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-lg font-bold">Transfer a paper card</h2>
      <p className="text-sm">
        Count the stamps on the patient&apos;s paper card, add them here, then
        keep or destroy the paper card. More than 5 needs the manager code.
      </p>
      {already > 0 ? (
        <p className="mt-2 rounded-xl bg-tint px-3 py-2 text-sm font-semibold">
          {already} paper {already === 1 ? "stamp has" : "stamps have"} already
          been transferred for this patient.
        </p>
      ) : null}
      <input type="hidden" name="patientId" value={patientId} />
      <label htmlFor="paper-stamps" className="mt-3 block font-semibold">
        Stamps on the paper card
        <input
          id="paper-stamps"
          name="stamps"
          type="number"
          inputMode="numeric"
          min={1}
          max={30}
          required
          value={count}
          onChange={(e) => setCount(e.target.value)}
          className={inputClass}
        />
      </label>
      <label htmlFor="paper-reason" className="mt-3 block font-semibold">
        Note
        <input
          id="paper-reason"
          name="reason"
          maxLength={200}
          defaultValue="Transferred from paper card"
          className={inputClass}
        />
      </label>
      {needsCode ? (
        <label htmlFor="paper-code" className="mt-3 block font-semibold">
          Manager code
          <input
            id="paper-code"
            name="managerCode"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            required
            className={`${inputClass} text-xl tracking-widest`}
          />
        </label>
      ) : null}
      <div className="mt-3">
        <Result state={state} />
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add paper stamps"}
        </PrimaryButton>
      </div>
    </form>
  );
}
