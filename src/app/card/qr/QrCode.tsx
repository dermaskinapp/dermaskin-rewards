"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type Qr = { svg: string; memberCode: string; expiresAt: number };

// Full-screen QR that refreshes every minute, so screenshots soon stop working.
export function QrCode() {
  const router = useRouter();
  const [qr, setQr] = useState<Qr | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/qr", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/sign-in");
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      setQr(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [router]);

  // First load straight away; then refresh just after each code's minute ends
  // (and retry every 5 seconds if offline).
  useEffect(() => {
    const wait = qr ? Math.max(qr.expiresAt - Date.now() + 500, 1000) : 0;
    const timer = setTimeout(load, failed ? 5000 : wait);
    return () => clearTimeout(timer);
  }, [qr, failed, load]);

  // Brighter screens scan better; keep the phone awake while showing the code.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (t: "screen") => Promise<typeof lock> };
    };
    nav.wakeLock
      ?.request("screen")
      .then((l) => (lock = l))
      .catch(() => {});
    return () => {
      lock?.release().catch(() => {});
    };
  }, []);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-white px-6 py-8 text-center">
      <h1 className="text-xl font-extrabold">Show this at reception</h1>
      <div
        className="mt-6 aspect-square w-full max-w-xs"
        role="img"
        aria-label="Your membership QR code"
        // Server-generated SVG from the qrcode library (no user content).
        dangerouslySetInnerHTML={qr ? { __html: qr.svg } : undefined}
      />
      {!qr && !failed ? <p className="mt-4">Loading…</p> : null}
      {failed ? (
        <p className="mt-4 font-semibold text-emergency" role="alert">
          Can&apos;t load your code. Check your internet connection.
        </p>
      ) : null}
      {qr ? (
        <>
          <p className="mt-6 text-sm">Member code</p>
          <p className="font-mono text-2xl font-bold tracking-[0.2em]">
            {qr.memberCode}
          </p>
          <p className="mt-2 text-sm text-sage-dark">
            The code changes every minute.
          </p>
        </>
      ) : null}
      <Link
        href="/card"
        className="mt-8 flex min-h-12 w-full max-w-xs items-center justify-center rounded-xl border-2 border-navy font-bold"
      >
        Back to my card
      </Link>
    </main>
  );
}
