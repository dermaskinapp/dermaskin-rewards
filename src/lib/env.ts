// Reads configuration from environment variables (set in Vercel and in
// .env.local for local development). Never hard-code keys in the code.

/**
 * Supabase project address, cleaned up: stray spaces, quote marks and any
 * path (e.g. "/rest/v1/" copied from the dashboard) are removed, leaving
 * just "https://<ref>.supabase.co".
 */
export function normaliseSupabaseUrl(
  raw: string | undefined,
): string | undefined {
  const value = raw
    ?.trim()
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!value) return undefined;
  try {
    return new URL(value).origin;
  } catch {
    return value; // left as is; the health check reports it as invalid
  }
}

export function publicSupabaseConfig() {
  const url = normaliseSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim().replace(
    /^["']|["']$/g,
    "",
  );
  if (!url || !key) return null;
  return { url, key };
}
