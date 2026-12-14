import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "@/lib/env";

export type Health =
  | { status: "not_configured" }
  | { status: "error"; message: string }
  | { status: "ok"; sites: string[] };

// Checks the app can reach the database, using the public key (so this also
// proves row-level security lets anonymous visitors read site details only).
export async function checkHealth(): Promise<Health> {
  const config = publicSupabaseConfig();
  if (!config) return { status: "not_configured" };
  try {
    const supabase = createClient(config.url, config.key, { auth: { persistSession: false } });
    const { data, error } = await supabase
      .from("sites")
      .select("name")
      .eq("active", true)
      .order("sort_order");
    if (error) return { status: "error", message: error.message };
    return { status: "ok", sites: data.map((s) => s.name as string) };
  } catch (e) {
    return { status: "error", message: e instanceof Error ? e.message : "Unknown error" };
  }
}
