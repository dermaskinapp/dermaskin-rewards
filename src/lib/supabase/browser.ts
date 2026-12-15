"use client";
import { createBrowserClient } from "@supabase/ssr";
import { publicSupabaseConfig } from "@/lib/env";

// Supabase client for use in the browser. Read-only by design: the database
// refuses all writes from browser sessions.
export function createClient() {
  const config = publicSupabaseConfig();
  if (!config) throw new Error("Supabase is not configured");
  return createBrowserClient(config.url, config.key);
}
