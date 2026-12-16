"use client";

import { useActionState, useState } from "react";
import { updateOfferTemplate, type TemplateState } from "@/app/actions/offers";
import { Notice, PrimaryButton } from "@/components/ui";
import { offerWordingProblem } from "@/lib/offers";
import type { OfferTemplate } from "@/lib/offers-data";

const inputClass =
  "mt-1 min-h-12 w-full rounded-xl border border-navy/25 bg-white px-4 text-base outline-none focus:ring-2 focus:ring-navy";

export function TemplateForm({
  template,
  who,
}: {
  template: OfferTemplate;
  who: string;
}) {
  const [state, action, pending] = useActionState<TemplateState, FormData>(
    updateOfferTemplate,
    {},
  );
  const [name, setName] = useState(template.name);
  const [message, setMessage] = useState(template.message);
  const bad = offerWordingProblem(`${name} ${message}`);
  const id = (f: string) => `${template.key}-${f}`;

  return (
    <form action={action} className="rounded-2xl bg-white p-4 shadow-sm">
      <input type="hidden" name="template" value={template.key} />
      <h2 className="text-xl font-extrabold">{template.name}</h2>
      <p className="text-sm">{who}</p>
      <label htmlFor={id("name")} className="mt-3 block font-semibold">
        Name
        <input
          id={id("name")}
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          className={inputClass}
        />
      </label>
      <label htmlFor={id("message")} className="mt-3 block font-semibold">
        Message the patient sees
        <textarea
          id={id("message")}
          name="message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={300}
          rows={3}
          className={`${inputClass} py-2`}
        />
      </label>
      {bad ? (
        <p className="mt-1 text-sm font-semibold text-emergency" role="alert">
          &ldquo;{bad}&rdquo; can&apos;t be used: offers must never name or
          imply Botox or any prescription-only medicine.
        </p>
      ) : null}
      <div className="mt-3 grid grid-cols-3 gap-3">
        <label htmlFor={id("value")} className="block font-semibold">
          £ off
          <input
            id={id("value")}
            name="value"
            inputMode="decimal"
            defaultValue={(template.valuePence / 100).toString()}
            className={inputClass}
          />
        </label>
        <label htmlFor={id("activate")} className="block font-semibold">
          Days to activate
          <input
            id={id("activate")}
            name="activateDays"
            type="number"
            min={1}
            max={365}
            defaultValue={template.activateDays}
            className={inputClass}
          />
        </label>
        <label htmlFor={id("use")} className="block font-semibold">
          Days to use
          <input
            id={id("use")}
            name="useDays"
            type="number"
            min={1}
            max={365}
            defaultValue={template.useDays}
            className={inputClass}
          />
        </label>
      </div>
      <p className="mt-2 text-sm">
        Changes apply to offers sent from now on; offers already sent keep their
        terms.
      </p>
      <div className="mt-3">
        {state.error ? <Notice tone="error">{state.error}</Notice> : null}
        {state.saved ? <Notice>Saved.</Notice> : null}
        <PrimaryButton type="submit" disabled={pending || Boolean(bad)}>
          {pending ? "Saving…" : `Save ${template.name}`}
        </PrimaryButton>
      </div>
    </form>
  );
}
