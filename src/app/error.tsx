"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";
import { Butterfly } from "@/components/Butterfly";

// Friendly fallback if a page fails unexpectedly (instead of a blank error screen).
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-12 text-center">
      <Butterfly size={56} className="text-sage" />
      <h1 className="mt-4 text-2xl font-extrabold">
        Sorry, something went wrong
      </h1>
      <p className="mt-2 text-base">
        Please try again. If it keeps happening, call us on 0161 850 5060.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-6 flex min-h-12 w-full items-center justify-center rounded-xl bg-navy px-5 text-base font-bold text-white"
      >
        Try again
      </button>
      <Link
        href="/"
        className="mt-4 min-h-12 text-base font-semibold underline"
      >
        Back to the start
      </Link>
    </main>
  );
}
