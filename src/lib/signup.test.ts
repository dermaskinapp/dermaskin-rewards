import { describe, expect, it } from "vitest";
import {
  normaliseEmail,
  normaliseUkMobile,
  parseDateOfBirth,
  parseSignup,
} from "./signup";

describe("UK mobile", () => {
  it.each([
    ["07700900123", "07700 900123"],
    ["07700 900 123", "07700 900123"],
    ["+44 7700 900123", "07700 900123"],
    ["+447700900123", "07700 900123"],
    ["0044 7700 900123", "07700 900123"],
    ["(07700) 900-123", "07700 900123"],
  ])("accepts %s", (input, expected) =>
    expect(normaliseUkMobile(input)).toBe(expected),
  );

  it.each(["0161 850 5060", "0770090012", "077009001234", "hello", ""])(
    "rejects %s",
    (input) => expect(normaliseUkMobile(input)).toBeNull(),
  );
});

describe("email", () => {
  it("lower-cases and trims", () =>
    expect(normaliseEmail("  Jo@Example.COM ")).toBe("jo@example.com"));
  it("rejects nonsense", () => expect(normaliseEmail("jo@example")).toBeNull());
});

describe("date of birth", () => {
  const today = new Date("2026-12-15T12:00:00Z");
  it("accepts a real past date", () =>
    expect(parseDateOfBirth("1990-02-28", today)).toBe("1990-02-28"));
  it("accepts 29 Feb in a leap year", () =>
    expect(parseDateOfBirth("1992-02-29", today)).toBe("1992-02-29"));
  it("rejects 29 Feb in other years", () =>
    expect(parseDateOfBirth("1991-02-29", today)).toBeNull());
  it("rejects future dates", () =>
    expect(parseDateOfBirth("2027-01-01", today)).toBeNull());
  it("rejects other formats", () =>
    expect(parseDateOfBirth("28/02/1990", today)).toBeNull());
});

describe("sign-up form", () => {
  const good = {
    fullName: "  Jo   Bloggs ",
    mobile: "07700900123",
    email: "Jo@Example.com",
    dateOfBirth: "1990-02-28",
  };

  it("tidies valid details", () => {
    expect(parseSignup({ ...good, referralCode: " abc2345 " })).toEqual({
      ok: true,
      data: {
        fullName: "Jo Bloggs",
        mobile: "07700 900123",
        email: "jo@example.com",
        dateOfBirth: "1990-02-28",
        marketingOptIn: false,
        referralCode: "ABC2345",
      },
    });
  });

  it("marketing is opt-in: only an explicit tick counts", () => {
    const r1 = parseSignup(good);
    const r2 = parseSignup({ ...good, marketingOptIn: "on" });
    expect(r1.ok && r1.data.marketingOptIn).toBe(false);
    expect(r2.ok && r2.data.marketingOptIn).toBe(true);
  });

  it("reports every problem at once", () => {
    const r = parseSignup({
      fullName: "J",
      mobile: "123",
      email: "x",
      dateOfBirth: "",
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(Object.keys(r.errors).sort()).toEqual([
        "dateOfBirth",
        "email",
        "fullName",
        "mobile",
      ]);
  });
});
