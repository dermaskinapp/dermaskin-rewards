"use client";

import Link from "next/link";
import { useActionState } from "react";
import { startSignIn, type FormState } from "@/app/actions/auth";
import { Field, Notice, PrimaryButton } from "@/components/ui";

export function SignInForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    startSignIn,
    {},
  );
  return (
    <form action={action} noValidate>
      {state.message ? <Notice tone="error">{state.message}</Notice> : null}
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.errors?.email}
        hint="We'll email you a code. No password needed."
      />
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Sending…" : "Email me a code"}
      </PrimaryButton>
      <p className="mt-6 text-center text-base">
        New here?{" "}
        <Link href="/join" className="font-bold underline">
          Join Dermaskin Rewards
        </Link>
      </p>
    </form>
  );
}
