"use client";

import jsQR from "jsqr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { lookupQr } from "@/app/actions/staff";
import { PrimaryButton } from "@/components/ui";

type Detector = {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
};
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

// Camera QR scanner. Uses the browser's built-in BarcodeDetector where
// available (Chrome on Android) and the jsQR library otherwise.
export function Scanner() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let lastTried = "";
    const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor })
      .BarcodeDetector;
    const detector = Ctor ? new Ctor({ formats: ["qr_code"] }) : null;

    async function decode(video: HTMLVideoElement): Promise<string | null> {
      if (detector) {
        try {
          const found = await detector.detect(video);
          return found[0]?.rawValue ?? null;
        } catch {
          /* fall through to jsQR */
        }
      }
      const canvas = canvasRef.current;
      if (!canvas || !video.videoWidth) return null;
      const scale = Math.min(1, 640 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return (
        jsQR(image.data, image.width, image.height, {
          inversionAttempts: "dontInvert",
        })?.data ?? null
      );
    }

    async function tick() {
      if (stopped) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        const text = await decode(video);
        if (text && text !== lastTried) {
          lastTried = text;
          setChecking(true);
          const result = await lookupQr(text);
          setChecking(false);
          if (result.ok) {
            stopped = true;
            // Camera off before leaving, so it does not reopen (and rescan
            // the same card) when reception comes back to this screen.
            setActive(false);
            router.push(`/staff/patient/${result.patientId}`);
            return;
          }
          setMessage(result.message);
        }
      }
      timer = setTimeout(tick, 250);
    }

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        stream = s;
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        const video = videoRef.current;
        if (video) {
          video.srcObject = s;
          video.play().catch(() => {});
        }
        tick();
      })
      .catch(() => {
        setMessage(
          "Can't open the camera. Allow camera access for this site, or use search below.",
        );
        setActive(false);
      });

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active, router]);

  return (
    <div className="mt-3">
      {active ? (
        <div className="relative overflow-hidden rounded-2xl bg-black">
          <video
            ref={videoRef}
            className="aspect-square w-full object-cover sm:aspect-video"
            muted
            playsInline
          />
          <div
            className="pointer-events-none absolute inset-[15%] rounded-2xl border-4 border-white/80"
            aria-hidden
          />
          {checking ? (
            <p className="absolute inset-x-0 bottom-0 bg-navy/80 p-2 text-center text-white">
              Checking…
            </p>
          ) : null}
        </div>
      ) : null}
      <canvas ref={canvasRef} className="hidden" />
      {message ? (
        <p
          className="mt-3 rounded-xl bg-emergency/10 px-4 py-3 text-base text-emergency"
          role="alert"
        >
          {message}
        </p>
      ) : null}
      <div className="mt-3">
        {active ? (
          <button
            type="button"
            onClick={() => setActive(false)}
            className="min-h-12 w-full rounded-xl border-2 border-navy font-bold"
          >
            Stop camera
          </button>
        ) : (
          <PrimaryButton
            type="button"
            onClick={() => {
              if (!navigator.mediaDevices?.getUserMedia) {
                setMessage(
                  "This device has no camera access here. Use search below.",
                );
                return;
              }
              setMessage(null);
              setActive(true);
            }}
          >
            Start scanning
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}
