import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "@/lib/env";

// Server-only client with the secret key. It bypasses row-level security, so
// only use it in server code that has already checked who is asking.
// All stamp, discount and redemption writes go through this client.
export function createAdminClient() {
  const url = publicSupabaseConfig()?.url;
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !secret)
    throw new Error(
      "SUPABASE_SECRET_KEY (or NEXT_PUBLIC_SUPABASE_URL) is not set in the environment",
    );
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
