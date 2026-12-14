import "server-only";
import { cookies } from "next/headers";
import type { SignupDetails } from "@/lib/signup";

// Short-lived, browser-only (httpOnly) cookies that carry the email address and
// sign-up details between "send me a code" and "here's my code". The details
// are the person's own and are re-checked on the server before use.
const EMAIL = "ds_pending_email";
const SIGNUP = "ds_pending_signup";
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60,
};

export async function setPending(email: string, signup?: SignupDetails) {
  const jar = await cookies();
  jar.set(EMAIL, email, options);
  if (signup) jar.set(SIGNUP, JSON.stringify(signup), options);
  else jar.delete(SIGNUP);
}

export async function getPendingEmail() {
  return (await cookies()).get(EMAIL)?.value ?? null;
}

export async function getPendingSignup(): Promise<unknown> {
  const raw = (await cookies()).get(SIGNUP)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function clearPending() {
  const jar = await cookies();
  jar.delete(EMAIL);
  jar.delete(SIGNUP);
}
