"use client";

import { useActionState } from "react";
import { deleteMyAccount, type DeleteState } from "@/app/actions/patient";
import { Notice } from "@/components/ui";

export function DeleteForm() {
  const [state, action, pending] = useActionState<DeleteState, FormData>(
    deleteMyAccount,
    {},
  );
  return (
    <form action={action} className="mt-6">
      <label htmlFor="confirm" className="block font-semibold">
        Type DELETE to confirm
        <input
          id="confirm"
          name="confirm"
          autoComplete="off"
          autoCapitalize="characters"
          required
          className="mt-1 min-h-12 w-full rounded-xl border border-navy/25 bg-white px-4 text-base outline-none focus:ring-2 focus:ring-navy"
        />
      </label>
      <div className="mt-4">
        {state.error ? <Notice tone="error">{state.error}</Notice> : null}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-xl bg-emergency px-5 font-bold text-white disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete my account"}
      </button>
    </form>
  );
}
