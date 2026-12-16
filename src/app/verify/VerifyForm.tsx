"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resendCode, verifyCode, type FormState } from "@/app/actions/auth";
import { Field, Notice, PrimaryButton } from "@/components/ui";

export function VerifyForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    verifyCode,
    {},
  );
  const [resendState, resend, resending] = useActionState<FormState>(
    resendCode,
    {},
  );

  return (
    <>
      <p className="mb-6 text-center text-base">
        We&apos;ve emailed a code to{" "}
        <strong className="break-all">{email}</strong>. It may take a minute,
        and check your junk folder.
      </p>
      <form action={action} noValidate>
        {state.message ? <Notice tone="error">{state.message}</Notice> : null}
        <Field
          label="Code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={10}
          required
          autoFocus
          error={state.errors?.code}
          className="block min-h-14 w-full rounded-xl border border-navy/25 bg-white px-4 text-center text-2xl tracking-[0.4em] text-navy outline-none focus:ring-2 focus:ring-navy"
        />
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? "Checking…" : "Continue"}
        </PrimaryButton>
      </form>
      <form action={resend} className="mt-4">
        {resendState.message ? <Notice>{resendState.message}</Notice> : null}
        <button
          type="submit"
          disabled={resending}
          className="min-h-12 w-full text-base font-semibold underline"
        >
          {resending ? "Sending…" : "Send a new code"}
        </button>
      </form>
      <p className="mt-2 text-center text-base">
        <Link href="/sign-in" className="underline">
          Use a different email
        </Link>
      </p>
    </>
  );
}
