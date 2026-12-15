import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { Suspense } from "react";
import { Butterfly } from "@/components/Butterfly";
import { siteUrl } from "@/lib/site-url";
import { InstallPanel } from "./InstallPanel";

export const metadata: Metadata = {
  title: "Install the app | Dermaskin Rewards",
};

// Open to everyone. Send or show this link (or its QR code) to put the app on
// a phone's home screen in as few taps as that phone allows.
export default function InstallPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-6">
      <p>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center font-semibold underline"
        >
          ← Dermaskin Rewards
        </Link>
      </p>
      <div className="mt-2 flex items-center gap-3">
        <Butterfly size={44} className="text-sage" />
        <h1 className="text-3xl font-extrabold">Install the app</h1>
      </div>
      <p className="mt-2 text-lg">
        Put Dermaskin on your home screen. It opens like an app and you stay
        signed in.
      </p>
      <InstallPanel />
      <Suspense fallback={null}>
        <ShareQr />
      </Suspense>
    </main>
  );
}

async function ShareQr() {
  const url = `${await siteUrl()}/install`;
  const svg = await QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    color: { dark: "#003F5E", light: "#FFFFFF" },
  });
  return (
    <section
      className="mt-10 rounded-2xl bg-white p-5 text-center shadow-sm"
      aria-label="Install on another phone"
    >
      <h2 className="text-lg font-bold">Installing on another phone?</h2>
      <p className="mt-1 text-base">
        Point its camera at this code, or send this link:
      </p>
      <div
        className="mx-auto mt-4 w-48"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="mt-3 break-all font-semibold" data-testid="install-link">
        {url.replace(/^https?:\/\//, "")}
      </p>
    </section>
  );
}
