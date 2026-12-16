"use client";

import Link from "next/link";
import { useActionState } from "react";
import { startSignup, type FormState } from "@/app/actions/auth";
import { Field, Notice, PrimaryButton } from "@/components/ui";

export function JoinForm({ referralCode }: { referralCode: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    startSignup,
    {},
  );
  const v = state.values ?? {};
  const e = state.errors ?? {};

  return (
    <form action={action} noValidate>
      {state.message ? (
        <Notice tone="error">
          {state.message}{" "}
          {state.suggestSignIn ? (
            <Link href="/sign-in" className="font-bold underline">
              Sign in
            </Link>
          ) : null}
        </Notice>
      ) : null}
      <input
        type="hidden"
        name="referralCode"
        value={v.referralCode ?? referralCode ?? ""}
      />
      <Field
        label="Full name"
        name="fullName"
        autoComplete="name"
        required
        defaultValue={v.fullName}
        error={e.fullName}
      />
      <Field
        label="Mobile number"
        name="mobile"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required
        defaultValue={v.mobile}
        error={e.mobile}
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={v.email}
        error={e.email}
        hint="We'll email you a code to sign in. No password needed."
      />
      <Field
        label="Date of birth"
        name="dateOfBirth"
        type="date"
        autoComplete="bday"
        required
        defaultValue={v.dateOfBirth}
        error={e.dateOfBirth}
      />

      <label className="mb-4 flex min-h-12 cursor-pointer items-start gap-3 rounded-xl bg-white p-4">
        <input
          type="checkbox"
          name="marketingOptIn"
          defaultChecked={v.marketingOptIn === "on"}
          className="mt-0.5 h-6 w-6 shrink-0 accent-navy"
        />
        <span className="text-base">
          I&apos;d like to receive offers from Dermaskin
        </span>
      </label>

      <p className="mb-6 text-sm">
        By joining you agree to us using your details to run your loyalty card.
        See our{" "}
        <a
          href="https://dermaskin.co.uk/privacy-policy/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline"
        >
          privacy policy
        </a>
        .
      </p>

      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Sending your code…" : "Join and email me a code"}
      </PrimaryButton>

      <p className="mt-6 text-center text-base">
        Already joined?{" "}
        <Link href="/sign-in" className="font-bold underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
