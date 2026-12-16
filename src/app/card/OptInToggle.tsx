"use client";

import { useActionState } from "react";
import { setMarketingOptIn, type OptInState } from "@/app/actions/patient";
import { Notice } from "@/components/ui";

export function OptInToggle({ optIn }: { optIn: boolean }) {
  const [state, action, pending] = useActionState<OptInState, FormData>(
    setMarketingOptIn,
    {},
  );
  const on = state.optIn ?? optIn;
  return (
    <form action={action} className="mt-6 rounded-2xl bg-white p-4 shadow-sm">
      <input type="hidden" name="optIn" value={on ? "no" : "yes"} />
      <p className="text-base">
        <strong>Offers from Dermaskin:</strong> {on ? "on" : "off"}
      </p>
      <p className="text-sm">
        {on
          ? "You'll see occasional offers (like a birthday treat) in this app."
          : "Turn on to see occasional offers (like a birthday treat) in this app."}{" "}
        <a href="https://dermaskin.co.uk/privacy-policy/" className="underline">
          Privacy policy
        </a>
      </p>
      {state.error ? (
        <div className="mt-2">
          <Notice tone="error">{state.error}</Notice>
        </div>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        aria-pressed={on}
        className="mt-3 min-h-12 w-full rounded-xl border-2 border-navy px-4 font-bold disabled:opacity-60"
      >
        {pending ? "Saving…" : on ? "Turn offers off" : "Turn offers on"}
      </button>
    </form>
  );
}
