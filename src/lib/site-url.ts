import "server-only";
import { headers } from "next/headers";

/**
 * The app's own address, for links patients share (e.g. invite links).
 * Uses SITE_URL if set (e.g. https://loyalty.dermaskin.co.uk); otherwise the
 * address this request came in on, so it is right on Vercel and locally.
 */
export async function siteUrl(): Promise<string> {
  const fixed = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (fixed && /^https?:\/\//.test(fixed)) return fixed;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto.split(",")[0]}://${host.split(",")[0]}`;
}
