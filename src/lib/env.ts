// Reads configuration from environment variables (set in Vercel and in
// .env.local for local development). Never hard-code keys in the code.

export function publicSupabaseConfig() {
  // Trim: a stray space or newline pasted into Vercel would otherwise break every call.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}
