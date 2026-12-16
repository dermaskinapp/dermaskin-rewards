"use client";

import { useActionState } from "react";
import { changeManagerCode, type CodeState } from "@/app/actions/staff";
import { Field, Notice, PrimaryButton } from "@/components/ui";

export function ManagerCodeForm() {
  const [state, action, pending] = useActionState<CodeState, FormData>(
    changeManagerCode,
    {},
  );
  return (
    <form action={action} className="mt-4">
      {state.saved ? <Notice>Manager code saved.</Notice> : null}
      {state.error ? <Notice tone="error">{state.error}</Notice> : null}
      <Field
        label="New code (6 to 10 digits)"
        name="code"
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        required
      />
      <Field
        label="Type it again"
        name="confirm"
        type="password"
        inputMode="numeric"
        autoComplete="new-password"
        required
      />
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save manager code"}
      </PrimaryButton>
    </form>
  );
}
