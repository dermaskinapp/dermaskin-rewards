import { describe, expect, it } from "vitest";
import { friendStatus, inviteMessage, whatsappUrl } from "./referral-text";
import { offerWordingProblem } from "./offers";

const now = new Date("2027-01-20T12:00:00Z");
const live = {
  usedAt: null,
  withdrawnAt: null,
  expiresAt: "2027-03-01T00:00:00Z",
};

describe("referral status", () => {
  it("waiting until the friend uses their coupon", () => {
    expect(friendStatus(live, null, now)).toBe("waiting");
  });
  it("earned once the referrer has a thank-you voucher (even if spent)", () => {
    expect(
      friendStatus({ ...live, usedAt: "2027-01-10T00:00:00Z" }, live, now),
    ).toBe("earned");
    expect(
      friendStatus(null, { ...live, usedAt: "2027-01-15T00:00:00Z" }, now),
    ).toBe("earned");
  });
  it("refunded when the thank-you was withdrawn", () => {
    expect(
      friendStatus(live, { ...live, withdrawnAt: "2027-01-12T00:00:00Z" }, now),
    ).toBe("refunded");
  });
  it("expired when the welcome coupon ran out unused", () => {
    expect(
      friendStatus({ ...live, expiresAt: "2027-01-01T00:00:00Z" }, null, now),
    ).toBe("expired");
  });
});

describe("invite message", () => {
  const msg = inviteMessage("https://loyalty.dermaskin.co.uk/r/ALEXREF");
  it("includes the link and the coupon terms", () => {
    expect(msg).toContain("https://loyalty.dermaskin.co.uk/r/ALEXREF");
    expect(msg).toContain("£20 welcome coupon");
    expect(msg).toContain("£120 or more");
  });
  it("never names or implies Botox or prescription medicines", () => {
    expect(offerWordingProblem(msg)).toBeNull();
  });
  it("builds a WhatsApp share link", () => {
    expect(whatsappUrl("Hi & £20")).toBe(
      "https://wa.me/?text=Hi%20%26%20%C2%A320",
    );
  });
});
