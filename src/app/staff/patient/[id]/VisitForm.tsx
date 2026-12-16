"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { recordVisit, type VisitState } from "@/app/actions/staff";
import { PrimaryButton } from "@/components/ui";
import { formatPence } from "@/lib/money";
import type { Redeemable, VisitContext } from "@/lib/staff-data";
import { DAILY_STAMP_CAP, parsePounds, previewVisit } from "@/lib/visit";

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});
const stamps = (n: number) => `${n} ${n === 1 ? "stamp" : "stamps"}`;

// The browser keeps this screen in memory after reception leaves it. Each
// "Next patient" swaps in a brand-new, empty form, so coming back to this
// patient later never shows the last visit's summary or old amounts.
export function VisitForm(props: { context: VisitContext; siteName: string }) {
  const [round, setRound] = useState(0);
  return (
    <VisitFormRound
      key={round}
      {...props}
      onNext={() => setRound((n) => n + 1)}
    />
  );
}

function VisitFormRound({
  context,
  siteName,
  onNext,
}: {
  context: VisitContext;
  siteName: string;
  onNext: () => void;
}) {
  const { patient, stampsToday, items } = context;
  const [state, action, pending] = useActionState<VisitState, FormData>(
    recordVisit,
    {},
  );
  const [total, setTotal] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [newPatient, setNewPatient] = useState(false);
  const [treatment, setTreatment] = useState(false);
  const [code, setCode] = useState("");

  const totalPence = parsePounds(total);
  const isEligible = (i: Redeemable) =>
    i.type !== "voucher" || (totalPence ?? 0) >= (i.minTotalPence ?? 0);
  const chosen = items.filter((i) => selected.includes(i.id) && isEligible(i));
  const preview = useMemo(
    () =>
      previewVisit({
        totalPence: totalPence ?? 0,
        items: chosen,
        stampsToday,
        stampsTotal: patient.stampsTotal,
      }),
    [totalPence, chosen, stampsToday, patient.stampsTotal],
  );
  const anyVoucher = chosen.some((i) => i.type === "voucher");
  const welcome = chosen.some((i) => i.voucherKind === "welcome");

  const blockers: string[] = [];
  if (total.trim() && totalPence === null)
    blockers.push("Enter the total as pounds, e.g. 200 or 200.50.");
  if (anyVoucher && !treatment)
    blockers.push("Tick to confirm the voucher is used on a treatment.");
  if (welcome && !newPatient)
    blockers.push('Tick "confirmed new patient" to use the welcome coupon.');
  if (preview.needsManagerCode && !/^\d{6,10}$/.test(code))
    blockers.push("More than 5 stamps: enter the manager code.");
  const canConfirm = totalPence !== null && blockers.length === 0 && !pending;

  if (state.done)
    return <Done done={state.done} name={patient.fullName} onNext={onNext} />;

  return (
    <form action={action}>
      <input type="hidden" name="patientId" value={patient.id} />

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h1 className="text-2xl font-extrabold">{patient.fullName}</h1>
        <p className="text-sm">
          {patient.mobile} · {patient.memberCode}
        </p>
        <Link
          href={`/staff/patient/${patient.id}/history`}
          className="mt-1 inline-flex min-h-11 items-center font-semibold underline"
        >
          History, refunds and corrections
        </Link>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-base sm:grid-cols-3">
          <div>
            <dt className="text-sm">Card</dt>
            <dd className="text-lg font-bold">{patient.stampsTotal % 10}/10</dd>
          </div>
          <div>
            <dt className="text-sm">Stamped today</dt>
            <dd className="text-lg font-bold">
              {stampsToday} of {DAILY_STAMP_CAP}
            </dd>
          </div>
          <div>
            <dt className="text-sm">Last visit</dt>
            <dd className="text-lg font-bold">
              {patient.lastVisitAt
                ? shortDate.format(new Date(patient.lastVisitAt))
                : "First visit"}
            </dd>
          </div>
        </dl>
        {context.isNewPatient || context.referredBy ? (
          <p className="mt-3 flex flex-wrap gap-2">
            {context.isNewPatient ? <Tag>New patient</Tag> : null}
            {context.referredBy ? (
              <Tag>Referred by {context.referredBy}</Tag>
            ) : null}
          </p>
        ) : null}
      </section>

      <section className="mt-5">
        <label htmlFor="total" className="block text-lg font-bold">
          Today&apos;s total before discounts
        </label>
        <p className="text-sm">
          Leave out deposits paid on earlier days and prescription medication.
        </p>
        <div className="mt-2 flex items-center rounded-xl border border-navy/25 bg-white focus-within:ring-2 focus-within:ring-navy">
          <span className="pl-4 text-2xl font-bold" aria-hidden>
            £
          </span>
          <input
            id="total"
            name="total"
            inputMode="decimal"
            autoComplete="off"
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            className="min-h-14 w-full rounded-xl bg-transparent px-2 text-2xl font-bold outline-none"
            placeholder="0"
          />
        </div>
      </section>

      <section className="mt-5">
        <h2 className="text-lg font-bold">Redeem today</h2>
        {items.length === 0 ? (
          <p className="mt-1 text-base">Nothing to redeem.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {items.map((i) => {
              const eligible = isEligible(i);
              return (
                <li key={i.id}>
                  <label
                    className={`flex min-h-14 items-center gap-3 rounded-xl bg-white px-4 py-2 ${eligible ? "cursor-pointer" : "opacity-60"}`}
                  >
                    <input
                      type="checkbox"
                      name={i.type}
                      value={i.id}
                      disabled={!eligible}
                      checked={selected.includes(i.id) && eligible}
                      onChange={(e) =>
                        setSelected((s) =>
                          e.target.checked
                            ? [...s, i.id]
                            : s.filter((x) => x !== i.id),
                        )
                      }
                      className="h-6 w-6 shrink-0 accent-navy"
                    />
                    <span className="flex-1">
                      <span className="block font-semibold">
                        {i.label}{" "}
                        <span className="whitespace-nowrap">
                          (−{formatPence(i.valuePence)})
                        </span>
                      </span>
                      <span className="block text-sm">
                        Use by {shortDate.format(new Date(i.expiresAt))}
                        {i.type === "voucher" && !eligible
                          ? " · needs a treatment of £120 or more"
                          : ""}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        {anyVoucher ? (
          <Check
            name="voucherTreatment"
            checked={treatment}
            onChange={setTreatment}
          >
            Voucher used on a treatment (not products or prescription
            medication)
          </Check>
        ) : null}
        {welcome ? (
          <Check
            name="confirmedNewPatient"
            checked={newPatient}
            onChange={setNewPatient}
          >
            Confirmed new patient (checked in Fresha)
          </Check>
        ) : null}
      </section>

      {totalPence !== null ? (
        <section className="mt-5 rounded-2xl bg-tint p-4" aria-live="polite">
          <h2 className="sr-only">Breakdown</h2>
          <p className="text-lg">
            {formatPence(preview.totalPence)}
            {chosen.map((i) => (
              <span key={i.id}>
                {" "}
                − {formatPence(i.valuePence)} {i.label}
              </span>
            ))}{" "}
            → patient pays <strong>{formatPence(preview.paidPence)}</strong> →{" "}
            <strong>{stamps(preview.stampsGiven)}</strong>
          </p>
          {preview.noStampsOffer ? (
            <p className="mt-2 font-semibold">
              No stamps this visit: a personal offer is being used.
            </p>
          ) : null}
          {preview.capped ? (
            <p className="mt-2 font-semibold">
              Daily limit: {stamps(stampsToday)} already today, so only{" "}
              {stamps(preview.stampsAllowedToday)} more (would have earned{" "}
              {preview.stampsEarned}).
            </p>
          ) : null}
          {preview.rewardsIssued > 0 ? (
            <p className="mt-2 font-semibold">
              Completes the card: a £50 reward will be issued.
            </p>
          ) : null}
        </section>
      ) : null}

      {preview.needsManagerCode ? (
        <section className="mt-5">
          <label htmlFor="managerCode" className="block text-lg font-bold">
            Manager code
          </label>
          <p className="text-sm">Needed for more than 5 stamps in one visit.</p>
          <input
            id="managerCode"
            name="managerCode"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="mt-2 min-h-12 w-full rounded-xl border border-navy/25 bg-white px-4 text-xl tracking-widest outline-none focus:ring-2 focus:ring-navy"
          />
        </section>
      ) : null}

      {blockers.length || state.error ? (
        <ul
          className="mt-5 space-y-1 rounded-xl bg-emergency/10 px-4 py-3 text-base font-medium text-emergency"
          role="alert"
        >
          {state.error ? <li>{state.error}</li> : null}
          {blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-5">
        <PrimaryButton type="submit" disabled={!canConfirm}>
          {pending ? "Saving…" : `Confirm at ${siteName}`}
        </PrimaryButton>
        <Link
          href="/staff"
          className="mt-3 flex min-h-12 items-center justify-center font-semibold underline"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-tint px-3 py-1 text-sm font-semibold">
      {children}
    </span>
  );
}

function Check({
  name,
  checked,
  onChange,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="mt-2 flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-navy bg-white px-4 py-2">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-6 w-6 shrink-0 accent-navy"
      />
      <span className="font-semibold">{children}</span>
    </label>
  );
}

function Done({
  done,
  name,
  onNext,
}: {
  done: NonNullable<VisitState["done"]>;
  name: string;
  onNext: () => void;
}) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm" role="status">
      <h1 className="text-2xl font-extrabold">Visit saved</h1>
      <p className="mt-1 text-base">{name}</p>
      <ul className="mt-4 space-y-2 text-lg">
        <li>
          <strong>{stamps(done.stampsGiven)}</strong> added
          {done.capped ? ` (daily limit; earned ${done.stampsEarned})` : ""}.
          Card now {done.onCard}/10.
        </li>
        <li>
          {formatPence(done.totalPence)}
          {done.discountPence ? ` − ${formatPence(done.discountPence)}` : ""} →
          paid {formatPence(done.paidPence)}
        </li>
        {done.redeemed.length ? (
          <li>Redeemed: {done.redeemed.join(", ")}</li>
        ) : null}
        {done.rewardsIssued > 0 ? (
          <li className="font-bold">
            Card complete: £50 reward issued
            {done.rewardsIssued > 1 ? ` ×${done.rewardsIssued}` : ""}.
          </li>
        ) : null}
        {done.thankYouVoucherTo ? (
          <li>£20 thank-you voucher sent to {done.thankYouVoucherTo}.</li>
        ) : null}
        {done.managerCodeUsed ? <li>Manager code used (logged).</li> : null}
      </ul>
      <Link
        href="/staff"
        onClick={onNext}
        className="mt-6 flex min-h-12 w-full items-center justify-center rounded-xl bg-navy font-bold text-white"
      >
        Next patient
      </Link>
    </section>
  );
}
