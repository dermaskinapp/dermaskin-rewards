import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "@/lib/env";

export type ServerKeyStatus = "ok" | "missing" | "rejected" | "error";

export type Health =
  | { status: "not_configured"; serverKey: ServerKeyStatus }
  | { status: "error"; message: string; serverKey: ServerKeyStatus }
  | { status: "ok"; sites: string[]; serverKey: ServerKeyStatus };

// Is the server-only secret key present and accepted? Never reveals the key.
async function checkServerKey(url: string | undefined): Promise<ServerKeyStatus> {
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !secret) return "missing";
  try {
    const admin = createClient(url, secret, { auth: { persistSession: false } });
    // app_settings is unreadable to the public key, so success proves the secret key works.
    const { error, status } = await admin.from("app_settings").select("id", { head: true, count: "exact" });
    if (!error) return "ok";
    if (status === 401 || status === 403 || /invalid|jwt|api key|unauthor/i.test(error.message)) return "rejected";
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
  try {
    const supabase = createClient(config.url, config.key, { auth: { persistSession: false } });
    const { data, error } = await supabase
      .from("sites")
      .select("name")
      .eq("active", true)
      .order("sort_order");
    if (error) return { status: "error", message: error.message, serverKey };
    return { status: "ok", sites: data.map((s) => s.name as string), serverKey };
  } catch (e) {
    return { status: "error", message: e instanceof Error ? e.message : "Unknown error", serverKey };
  }
}
