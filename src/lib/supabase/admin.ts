import "server-only";
import { createClient } from "@supabase/supabase-js";

// Server-only client with the secret key. It bypasses row-level security, so
// only use it in server code that has already checked who is asking.
// All stamp, discount and redemption writes go through this client.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Supabase admin access is not configured");
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
