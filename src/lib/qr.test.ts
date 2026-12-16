import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { createQrToken, verifyQrToken } from "./qr";

const key = "test-key";
const t0 = Date.UTC(2027, 0, 10, 10, 0, 5);

describe("QR tokens", () => {
  it("a fresh token is accepted and names the member", () => {
    const { token } = createQrToken("ALEX2345", t0, key);
    expect(verifyQrToken(token, t0 + 5_000, key)).toEqual({
      ok: true,
      memberCode: "ALEX2345",
    });
  });
  it("still accepted in the next minute (grace)", () => {
    const { token } = createQrToken("ALEX2345", t0, key);
    expect(verifyQrToken(token, t0 + 60_000, key).ok).toBe(true);
  });
  it("a screenshot stops working after about two minutes", () => {
    const { token } = createQrToken("ALEX2345", t0, key);
    expect(verifyQrToken(token, t0 + 125_000, key)).toEqual({
      ok: false,
      reason: "expired",
    });
  });
  it("editing the member code breaks the signature", () => {
    const { token } = createQrToken("ALEX2345", t0, key);
    expect(
      verifyQrToken(token.replace("ALEX2345", "SAM23456"), t0, key),
    ).toEqual({ ok: false, reason: "invalid" });
  });
  it("a token signed with another key is refused", () => {
    const { token } = createQrToken("ALEX2345", t0, "other-key");
    expect(verifyQrToken(token, t0, key).ok).toBe(false);
  });
  it("random text is refused", () =>
    expect(verifyQrToken("hello", t0, key).ok).toBe(false));
});
