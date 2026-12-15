"use client";

import { useSyncExternalStore } from "react";
import { detectMode, type InstallMode } from "./install-mode";

// The browser's "install this app" offer (Chrome, Edge, Samsung Internet).
// A small script in the root layout catches it as soon as the page opens and
// keeps it on window.__dsInstall, so any page can show an Install button.
export type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __dsInstall?: InstallEvent | null;
    __dsInstalled?: boolean;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("ds-install", onChange);
  window.addEventListener("appinstalled", onChange);
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("ds-install", onChange);
    window.removeEventListener("appinstalled", onChange);
    media.removeEventListener("change", onChange);
  };
}

function currentMode(): InstallMode {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as { standalone?: boolean }).standalone);
  return detectMode(
    navigator.userAgent,
    standalone,
    Boolean(window.__dsInstalled),
  );
}

/** How this phone can install the app, and the browser's own install offer if it made one. */
export function useInstall() {
  const mode = useSyncExternalStore(
    subscribe,
    currentMode,
    () => "server" as InstallMode,
  );
  const offer = useSyncExternalStore(
    subscribe,
    () => window.__dsInstall ?? null,
    () => null,
  );
  return {
    mode,
    canPrompt: mode !== "installed" && offer !== null,
    /** Opens the phone's install screen. Returns true if they chose Install. */
    async install(): Promise<boolean> {
      if (!offer) return false;
      await offer.prompt();
      const { outcome } = await offer.userChoice;
      window.__dsInstall = null; // an offer can only be used once
      window.dispatchEvent(new Event("ds-install"));
      return outcome === "accepted";
    },
  };
}
