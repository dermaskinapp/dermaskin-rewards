import { describe, expect, it } from "vitest";
import { formatPence, ukDate } from "./money";

describe("formatPence", () => {
  it("shows whole pounds without pence", () => expect(formatPence(5000)).toBe("£50"));
  it("shows pence when present", () => expect(formatPence(12550)).toBe("£125.50"));
  it("handles thousands", () => expect(formatPence(123400)).toBe("£1,234"));
  it("rejects fractional pence", () => expect(() => formatPence(10.5)).toThrow());
});

describe("ukDate (used for the 6-stamps-per-day cap)", () => {
  it("uses UK time in winter (GMT)", () => {
    expect(ukDate(new Date("2026-12-24T23:30:00Z"))).toBe("2026-12-24");
  });
  it("uses UK time in summer (BST): 23:30 UTC is already the next day", () => {
    expect(ukDate(new Date("2027-06-10T23:30:00Z"))).toBe("2027-06-11");
  });
});
