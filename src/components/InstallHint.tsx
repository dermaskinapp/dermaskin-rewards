"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "ds-install-dismissed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

// Where the app is running: "installed", "ios" (Safari, not yet added),
// "dismissed", or "browser". On the server it is unknown, so nothing shows.
function where(): string {
  if (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) {
    return "installed";
  }
  if (localStorage.getItem(DISMISS_KEY)) return "dismissed";
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "ios";
  return "browser";
}

/** "Add Dermaskin to your home screen", shown once until dismissed. */
export function InstallHint() {
  const mode = useSyncExternalStore(subscribe, where, () => "server");
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // show our own button instead of the browser's banner
      setPrompt(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden || mode === "server" || mode === "installed" || mode === "dismissed") return null;
  if (mode === "browser" && !prompt) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setHidden(true);
  };

  return (
    <section className="mt-6 rounded-2xl border-2 border-sage bg-white p-4" aria-label="Add to home screen">
      <p className="font-bold">Add Dermaskin to your home screen</p>
      {mode === "ios" ? (
        <p className="mt-1 text-base">
          Tap the <strong>Share</strong> button at the bottom of Safari, then <strong>Add to Home Screen</strong>. Your
          card opens like an app, and you stay signed in.
        </p>
      ) : (
        <p className="mt-1 text-base">Open your card like an app, straight from your phone&apos;s home screen.</p>
      )}
      <div className="mt-3 flex gap-3">
        {prompt ? (
          <button
            type="button"
            onClick={async () => {
              await prompt.prompt();
              await prompt.userChoice;
              setPrompt(null);
              setHidden(true);
            }}
            className="min-h-12 flex-1 rounded-xl bg-navy px-4 font-bold text-white"
          >
            Install the app
          </button>
        ) : null}
        <button type="button" onClick={dismiss} className="min-h-12 rounded-xl px-4 font-semibold underline">
          Not now
        </button>
      </div>
    </section>
  );
}
