import { describe, expect, it } from "vitest";
import { isNightUK, ukHour } from "@/content/emergency";
import { telHref, whatsappChatUrl } from "./phone";

describe("phone links", () => {
  it("makes international tel: links from UK numbers", () => {
    expect(telHref("0161 850 5060")).toBe("tel:+441618505060");
    expect(telHref("07465 419942")).toBe("tel:+447465419942");
    expect(telHref("+44 161 850 5060")).toBe("tel:+441618505060");
  });
  it("makes WhatsApp chat links", () => {
    expect(whatsappChatUrl("0161 850 5060")).toBe("https://wa.me/441618505060");
  });
});

describe("emergency night message (23:00 to 07:00 UK time)", () => {
  it("uses UK time, including summer time", () => {
    expect(ukHour(new Date("2027-01-10T22:30:00Z"))).toBe(22);
    expect(ukHour(new Date("2027-07-10T22:30:00Z"))).toBe(23); // BST
  });
  it.each([
    ["2027-01-10T22:59:00Z", false],
    ["2027-01-10T23:00:00Z", true],
    ["2027-01-11T03:00:00Z", true],
    ["2027-01-11T06:59:00Z", true],
    ["2027-01-11T07:00:00Z", false],
    ["2027-01-11T12:00:00Z", false],
    ["2027-07-10T22:00:00Z", true], // 23:00 BST
    ["2027-07-11T06:00:00Z", false], // 07:00 BST
  ])("%s -> night %s", (iso, night) => {
    expect(isNightUK(new Date(iso))).toBe(night);
  });
});
