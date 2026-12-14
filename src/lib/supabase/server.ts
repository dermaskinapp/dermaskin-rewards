import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicSupabaseConfig } from "@/lib/env";

// Supabase client acting as the signed-in user (row-level security applies).
// Use in Server Components, Server Actions and Route Handlers.
export async function createClient() {
  // Read cookies first: this marks the caller as per-request (never prerendered).
  const cookieStore = await cookies();
  const config = publicSupabaseConfig();
  if (!config) throw new Error("Supabase is not configured");
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The session is refreshed by the proxy instead.
        }
      },
    },
  });
}
