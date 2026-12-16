import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "@/lib/env";

export type ServerKeyStatus = "ok" | "missing" | "rejected" | "error";

export type Health =
  | { status: "not_configured"; serverKey: ServerKeyStatus }
  | {
      status: "error";
      reason: string;
      supabaseHost: string;
      message: string;
      serverKey: ServerKeyStatus;
    }
  | {
      status: "ok";
      sites: string[];
      supabaseHost: string;
      serverKey: ServerKeyStatus;
    };

/** Plain-English reason for a failed database call (no secrets involved). */
function explain(status: number, text: string): string {
  if (/ENOTFOUND|EAI_AGAIN|Invalid URL|Failed to parse URL/i.test(text)) {
    return "the Supabase address (NEXT_PUBLIC_SUPABASE_URL) does not exist; check it in Vercel";
  }
  if (status === 401 || status === 403 || /api key|jwt/i.test(text)) {
    return "Supabase rejected the public key (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY); check it in Vercel";
  }
  if (status === 404 && /PGRST125|Invalid path/i.test(text)) {
    return "the Supabase address has an extra path; it should be just https://<project>.supabase.co";
  }
  if (status === 404 && /sites|relation|schema/i.test(text)) {
    return "the database tables are missing (setup SQL not run in this Supabase project)";
  }
  if (
    status === 540 ||
    status === 502 ||
    status === 503 ||
    /paused/i.test(text)
  ) {
    return "the Supabase project is paused or restarting; check the Supabase dashboard";
  }
  if (/timeout|ETIMEDOUT|ECONNRESET|ECONNREFUSED|fetch failed/i.test(text)) {
    return "could not connect to Supabase (address wrong, or Supabase temporarily down)";
  }
  return `unexpected error (HTTP ${status}${text.trim() ? `: ${text.trim().slice(0, 120)}` : ""})`;
}

// Is the server-only secret key present and accepted? Never reveals the key.
async function checkServerKey(
  url: string | undefined,
): Promise<ServerKeyStatus> {
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !secret) return "missing";
  try {
    const admin = createClient(url, secret, {
      auth: { persistSession: false },
    });
    // app_settings is unreadable to the public key, so success proves the secret key works.
    const { error, status } = await admin
      .from("app_settings")
      .select("id", { head: true, count: "exact" });
    if (!error) return "ok";
    if (
      status === 401 ||
      status === 403 ||
      /invalid|jwt|api key|unauthor/i.test(error.message)
    )
      return "rejected";
    return "error";
  } catch {
    return "error";
  }
}

// Checks the app can reach the database with the public key (and that row-level
// security lets anonymous visitors read site details), plus the secret key.
export async function checkHealth(): Promise<Health> {
  const config = publicSupabaseConfig();
  const serverKey = await checkServerKey(config?.url);
  if (!config) return { status: "not_configured", serverKey };
  let supabaseHost = "(invalid address)";
  try {
    supabaseHost = new URL(config.url).host;
  } catch {
    return {
      status: "error",
      reason: explain(0, "Invalid URL"),
      supabaseHost,
      message: "Invalid URL",
      serverKey,
    };
  }
  try {
    const supabase = createClient(config.url, config.key, {
      auth: { persistSession: false },
    });
    const { data, error, status } = await supabase
      .from("sites")
      .select("name")
      .eq("active", true)
      .order("sort_order");
    if (error) {
      const text = `${error.code ?? ""} ${error.message} ${error.details ?? ""} ${error.hint ?? ""}`;
      return {
        status: "error",
        reason: explain(status, text),
        supabaseHost,
        message: error.message,
        serverKey,
      };
    }
    return {
      status: "ok",
      sites: data.map((s) => s.name as string),
      supabaseHost,
      serverKey,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return {
      status: "error",
      reason: explain(0, message),
      supabaseHost,
      message,
      serverKey,
    };
  }
}
