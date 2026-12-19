"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useInstall } from "@/lib/install";

const box = "mt-6 rounded-2xl border-2 border-sage bg-white p-5";

/** Safari's Share icon: a square with an arrow pointing up. */
function ShareIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="mx-1 inline h-6 w-6 -translate-y-0.5 align-middle text-[#007AFF]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5v10h14V11h-1" />
    </svg>
  );
}

const lastStep = (
  <>
    Open <strong>Dermaskin</strong> from your home screen and tap{" "}
    <strong>Join now</strong> (or <strong>Sign in</strong> if you already have
    an account).
  </>
);

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="mt-3 list-decimal space-y-2 pl-6 text-lg">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ol>
  );
}

/** The Install button where the phone allows it, otherwise the exact taps for this phone. */
export function InstallPanel() {
  const { mode, canPrompt, install } = useInstall();
  const [done, setDone] = useState(false);
  const router = useRouter();

  // Some phones open the installed app on this page: go to the app's start.
  useEffect(() => {
    if (mode === "installed") router.replace("/");
  }, [mode, router]);

  if (mode === "server") return <div className={box} aria-busy="true" />;

  if (done || mode === "installed") {
    return (
      <section className={box} role="status">
        <p className="text-xl font-bold">The app is installed</p>
        <p className="mt-1 text-lg">
          Open <strong>Dermaskin</strong> from your home screen (it may be on
          the last page or in your app list), then tap <strong>Join now</strong>{" "}
          or <strong>Sign in</strong>.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-12 items-center font-semibold underline"
        >
          Open Dermaskin Rewards
        </Link>
      </section>
    );
  }

  if (canPrompt) {
    return (
      <section className={box}>
        <button
          type="button"
          onClick={async () => setDone(await install())}
          className="min-h-16 w-full rounded-2xl bg-navy px-5 text-xl font-bold text-white shadow-md"
        >
          Install the app
        </button>
        <p className="mt-3 text-base">
          Then tap <strong>Install</strong> on the box that appears. Open{" "}
          <strong>Dermaskin</strong> from your home screen and tap{" "}
          <strong>Join now</strong> (or <strong>Sign in</strong>).
        </p>
      </section>
    );
  }

  return (
    <section className={box} aria-label="How to install">
      {mode === "in-app" ? (
        <>
          <p className="text-xl font-bold">
            First, open this page in your browser
          </p>
          <p className="mt-1 text-lg">
            It&apos;s open inside another app, which can&apos;t install it.
          </p>
          <Steps
            items={[
              <>
                Tap <strong>⋮</strong> or <strong>•••</strong> at the top of the
                screen.
              </>,
              <>
                Choose <strong>Open in Chrome</strong>,{" "}
                <strong>Open in browser</strong> or{" "}
                <strong>Open in Safari</strong>.
              </>,
              <>Follow the steps on the page that opens.</>,
            ]}
          />
        </>
      ) : mode === "ios-safari" ? (
        <>
          <p className="text-xl font-bold">On iPhone: add it from Safari</p>
          <p className="mt-1 text-base">
            Apple doesn&apos;t allow an install button, so it&apos;s done from
            Safari&apos;s Share menu.
          </p>
          <Steps
            items={[
              <>
                Tap <strong>Share</strong>
                <ShareIcon />
                at the bottom of the screen. (On newer iPhones, tap{" "}
                <strong>•••</strong> first, then <strong>Share</strong>.)
              </>,
              <>
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </>,
              <>
                Tap <strong>Add</strong> (leave <strong>Open as Web App</strong>{" "}
                switched on if you see it).
              </>,
              lastStep,
            ]}
          />
          <p className="mt-4 rounded-xl bg-tint px-3 py-2 text-base">
            Tip: add it <strong>before</strong> you join or sign in, then do
            that inside the app. That way you stay signed in.
          </p>
        </>
      ) : mode === "ios-other" ? (
        <Steps
          items={[
            <>
              Open this page in <strong>Safari</strong> (type{" "}
              <strong>loyalty.dermaskin.co.uk/install</strong>).
            </>,
            <>
              Tap <strong>Share</strong>
              <ShareIcon />
              (or <strong>•••</strong> then <strong>Share</strong>).
            </>,
            <>
              Scroll down, tap <strong>Add to Home Screen</strong>, then{" "}
              <strong>Add</strong>.
            </>,
            lastStep,
          ]}
        />
      ) : mode === "samsung" ? (
        <Steps
          items={[
            <>
              Tap <strong>≡</strong> at the bottom right.
            </>,
            <>
              Tap <strong>Add page to</strong>, then{" "}
              <strong>Home screen</strong>.
            </>,
            <>
              Tap <strong>Add</strong>.
            </>,
            lastStep,
          ]}
        />
      ) : mode === "android-chrome" || mode === "android-other" ? (
        <Steps
          items={[
            <>
              Tap <strong>⋮</strong> at the top right.
            </>,
            <>
              Tap <strong>Install app</strong> or{" "}
              <strong>Add to Home screen</strong>.
            </>,
            <>
              Tap <strong>Install</strong> (choose{" "}
              <strong>Add automatically</strong> if asked).
            </>,
            lastStep,
          ]}
        />
      ) : null}
      {mode === "android-chrome" ||
      mode === "android-other" ||
      mode === "samsung" ? (
        <p className="mt-4 text-base">
          Not there? If you opened the link from WhatsApp, Gmail or a text, tap{" "}
          <strong>⋮</strong> and choose <strong>Open in Chrome</strong> first.
        </p>
      ) : null}
      {mode === "desktop" ? (
        <>
          <p className="text-xl font-bold">Open this on your phone</p>
          <p className="mt-1 text-lg">
            Scan the code below with your phone&apos;s camera.
          </p>
        </>
      ) : null}
    </section>
  );
}
