import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Butterfly } from "./Butterfly";

// Shared building blocks. Touch targets are at least 44px tall.

export function AuthShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">
      <Link
        href="/"
        className="flex items-center gap-2 self-center"
        aria-label="Dermaskin Rewards home"
      >
        <Butterfly size={36} className="text-sage" />
        <span className="font-heading text-2xl font-extrabold">
          <span className="text-navy">derma</span>
          <span className="text-sage-dark">skin</span>
        </span>
      </Link>
      <h1 className="mt-6 text-center text-2xl font-extrabold">{title}</h1>
      <div className="mt-6">{children}</div>
    </main>
  );
}

export function Field({
  label,
  name,
  error,
  hint,
  ...input
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
} & ComponentProps<"input">) {
  const id = `f-${name}`;
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="mb-1 text-sm text-sage-dark">
          {hint}
        </p>
      ) : null}
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`block min-h-12 w-full rounded-xl border bg-white px-4 text-base text-navy outline-none focus:ring-2 focus:ring-navy ${
          error ? "border-emergency" : "border-navy/25"
        }`}
        {...input}
      />
      {error ? (
        <p
          id={`${id}-error`}
          className="mt-1 text-sm font-medium text-emergency"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function PrimaryButton({
  children,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      {...props}
      className={`flex min-h-12 w-full items-center justify-center rounded-xl bg-navy px-5 text-base font-bold text-white disabled:opacity-60 ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function SecondaryLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-navy px-5 text-base font-bold text-navy"
    >
      {children}
    </Link>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "error";
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`mb-4 rounded-xl px-4 py-3 text-sm ${
        tone === "error"
          ? "bg-emergency/10 text-emergency"
          : "bg-tint text-navy"
      }`}
    >
      {children}
    </div>
  );
}

export function PrimaryLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-12 w-full items-center justify-center rounded-xl bg-navy px-5 text-base font-bold text-white"
    >
      {children}
    </Link>
  );
}
