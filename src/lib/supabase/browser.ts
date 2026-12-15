"use client";
import { createBrowserClient } from "@supabase/ssr";

// Supabase client for use in the browser. Read-only by design: the database
// refuses all writes from browser sessions.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, ""),
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!.trim(),
  );
}
