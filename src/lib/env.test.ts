import { describe, expect, it } from "vitest";
import { normaliseSupabaseUrl } from "./env";

describe("Supabase address clean-up", () => {
  it.each([
    "https://abcd.supabase.co",
    "https://abcd.supabase.co/",
    "https://abcd.supabase.co/rest/v1",
    "https://abcd.supabase.co/rest/v1/",
    "  https://abcd.supabase.co \n",
    '"https://abcd.supabase.co"',
  ])("%j -> base address", (raw) =>
    expect(normaliseSupabaseUrl(raw)).toBe("https://abcd.supabase.co"),
  );

  it("missing stays missing", () =>
    expect(normaliseSupabaseUrl(undefined)).toBeUndefined());
  it("non-address is passed through for the health check to flag", () =>
    expect(normaliseSupabaseUrl("dermaskin-loyalty")).toBe(
      "dermaskin-loyalty",
    ));
});
