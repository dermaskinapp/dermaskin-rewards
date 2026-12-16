"use client";

import { useActionState } from "react";
import { activateOffer, type ActivateState } from "@/app/actions/offers";
import { Notice, PrimaryButton } from "@/components/ui";

export function ActivateButton({
  offerId,
  name,
}: {
  offerId: string;
  name: string;
}) {
  const [state, action, pending] = useActionState<ActivateState, FormData>(
    activateOffer,
    {},
  );
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="offerId" value={offerId} />
      {state.error ? <Notice tone="error">{state.error}</Notice> : null}
      <PrimaryButton
        type="submit"
        disabled={pending}
        aria-label={`Activate ${name}`}
      >
        {pending ? "Activating…" : "Activate"}
      </PrimaryButton>
    </form>
  );
}
