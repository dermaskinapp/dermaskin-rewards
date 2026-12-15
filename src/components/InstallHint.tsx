"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useInstall } from "@/lib/install";

const DISMISS_KEY = "ds-install-dismissed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** "Add Dermaskin to your home screen" on the card, shown until installed or dismissed. */
export function InstallHint() {
  const { mode, canPrompt, install } = useInstall();
  const dismissed = useSyncExternalStore(
    subscribe,
    () => Boolean(localStorage.getItem(DISMISS_KEY)),
    () => true,
  );
  const [hidden, setHidden] = useState(false);

  if (
    hidden ||
    dismissed ||
    mode === "server" ||
    mode === "installed" ||
    mode === "desktop"
  )
    return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setHidden(true);
  };

  return (
    <section
      className="mt-6 rounded-2xl border-2 border-sage bg-white p-4"
      aria-label="Add to home screen"
    >
      <p className="font-bold">Add Dermaskin to your home screen</p>
      {mode === "ios-safari" ? (
        <p className="mt-1 text-base">
          Tap the <strong>Share</strong> button in Safari, then{" "}
          <strong>Add to Home Screen</strong>. Your card opens like an app, and
          you stay signed in.
        </p>
      ) : (
        <p className="mt-1 text-base">
          Open your card like an app, and stay signed in.
        </p>
      )}
      <div className="mt-3 flex gap-3">
        {canPrompt ? (
          <button
            type="button"
            onClick={async () => {
              if (await install()) setHidden(true);
            }}
            className="min-h-12 flex-1 rounded-xl bg-navy px-4 font-bold text-white"
          >
            Install the app
          </button>
        ) : mode === "ios-safari" ? null : (
          <Link
            href="/install"
            className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-navy px-4 font-bold text-white"
          >
            Show me how
          </Link>
        )}
        <button
          type="button"
          onClick={dismiss}
          className="min-h-12 rounded-xl px-4 font-semibold underline"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
