import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Short-lived signed QR tokens: "DS1.<member code>.<minute window>.<signature>".
// A token is valid for its 60-second window plus one window of grace, so a
// screenshot stops working within about two minutes. Checked on the server.

export const QR_WINDOW_SECONDS = 60;

function signingKey(): string {
  const explicit = process.env.QR_SIGNING_SECRET?.trim();
  if (explicit) return explicit;
  // Fallback: derive a dedicated key from the server secret (never sent anywhere).
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!secret) throw new Error("QR signing key is not configured");
  return createHmac("sha256", secret).update("dermaskin-qr-v1").digest("hex");
}

function signature(memberCode: string, window: number, key: string) {
  return createHmac("sha256", key)
    .update(`${memberCode}.${window}`)
    .digest("base64url")
    .slice(0, 16);
}

export function windowAt(nowMs: number) {
  return Math.floor(nowMs / 1000 / QR_WINDOW_SECONDS);
}

export function createQrToken(
  memberCode: string,
  nowMs = Date.now(),
  key = signingKey(),
) {
  const window = windowAt(nowMs);
  return {
    token: `DS1.${memberCode}.${window}.${signature(memberCode, window, key)}`,
    expiresAt: (window + 1) * QR_WINDOW_SECONDS * 1000,
  };
}

export type QrCheck =
  | { ok: true; memberCode: string }
  | { ok: false; reason: "invalid" | "expired" };

export function verifyQrToken(
  token: string,
  nowMs = Date.now(),
  key = signingKey(),
): QrCheck {
  const m = /^DS1\.([A-Z0-9]{4,12})\.(\d{1,12})\.([A-Za-z0-9_-]{16})$/.exec(
    token.trim(),
  );
  if (!m) return { ok: false, reason: "invalid" };
  const [, memberCode, windowText, sig] = m;
  const window = Number(windowText);
  const expected = Buffer.from(signature(memberCode, window, key));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given))
    return { ok: false, reason: "invalid" };
  const now = windowAt(nowMs);
  if (window > now + 1 || window < now - 1)
    return { ok: false, reason: "expired" };
  return { ok: true, memberCode };
}
