import { describe, expect, it } from "vitest";
import { formatPence, nextDay, ukDate, ukDayStart } from "./money";

describe("formatPence", () => {
  it("shows whole pounds without pence", () =>
    expect(formatPence(5000)).toBe("£50"));
  it("shows pence when present", () =>
    expect(formatPence(12550)).toBe("£125.50"));
  it("handles thousands", () => expect(formatPence(123400)).toBe("£1,234"));
  it("rejects fractional pence", () =>
    expect(() => formatPence(10.5)).toThrow());
});

describe("ukDate (used for the 6-stamps-per-day cap)", () => {
  it("uses UK time in winter (GMT)", () => {
    expect(ukDate(new Date("2026-12-24T23:30:00Z"))).toBe("2026-12-24");
  });
  it("uses UK time in summer (BST): 23:30 UTC is already the next day", () => {
    expect(ukDate(new Date("2027-06-10T23:30:00Z"))).toBe("2027-06-11");
  });
});

describe("ukDayStart (audit log date filter)", () => {
  it("winter days start at midnight GMT", () => {
    expect(ukDayStart("2026-12-15")).toBe("2026-12-15T00:00:00.000Z");
  });
  it("summer days start at 23:00 UTC the day before (BST)", () => {
    expect(ukDayStart("2027-07-01")).toBe("2027-06-30T23:00:00.000Z");
  });
  it("clock-change days start at the right moment", () => {
    expect(ukDayStart("2027-03-28")).toBe("2027-03-28T00:00:00.000Z"); // clocks go forward at 01:00
    expect(ukDayStart("2027-10-31")).toBe("2027-10-30T23:00:00.000Z"); // clocks go back at 02:00 BST
  });
  it("rejects anything that is not a date", () => {
    expect(() => ukDayStart("2027-13-45")).toThrow();
    expect(() => ukDayStart("yesterday")).toThrow();
  });
  it("nextDay crosses months and years", () => {
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
    expect(nextDay("2027-02-28")).toBe("2027-03-01");
  });
});
