import { describe, expect, it } from "vitest";
import { parsePounds, previewVisit } from "./visit";

const reward = { label: "£50 loyalty reward", valuePence: 5000 };
const birthday = { label: "Birthday treat", valuePence: 2500 };
const base = { items: [], stampsToday: 0, stampsTotal: 0 };

// The worked examples from BUILD_BRIEF section 3.
describe("worked examples", () => {
  it("£360 total, nothing redeemed -> £360 paid -> 4 stamps", () => {
    const r = previewVisit({ ...base, totalPence: 36000 });
    expect([r.paidPence, r.stampsGiven]).toEqual([36000, 4]);
  });

  it("£50 deposit last week, £310 today -> enter £310 -> 3 stamps", () => {
    expect(previewVisit({ ...base, totalPence: 31000 }).stampsGiven).toBe(3);
  });

  it("£200 + £50 reward -> £150 paid -> 1 stamp", () => {
    const r = previewVisit({ ...base, totalPence: 20000, items: [reward] });
    expect([r.paidPence, r.stampsGiven]).toEqual([15000, 1]);
  });

  it("£200 + £25 birthday offer + £50 reward -> £125 paid -> 1 stamp", () => {
    const r = previewVisit({
      ...base,
      totalPence: 20000,
      items: [birthday, reward],
    });
    expect([r.paidPence, r.stampsGiven]).toEqual([12500, 1]);
  });

  it("£520 -> 6 stamps, needs manager code", () => {
    const r = previewVisit({ ...base, totalPence: 52000 });
    expect([r.stampsGiven, r.needsManagerCode]).toEqual([6, true]);
  });

  it("patient on 8 stamps earns 4 -> card complete, £50 reward issued, 2 on the new card", () => {
    const r = previewVisit({ ...base, totalPence: 32000, stampsTotal: 8 });
    expect([r.stampsGiven, r.rewardsIssued, r.onCardAfter]).toEqual([4, 1, 2]);
  });

  it("already 4 stamps today, spends £400 -> only 2 more allowed; cap shown", () => {
    const r = previewVisit({ ...base, totalPence: 40000, stampsToday: 4 });
    expect([
      r.stampsEarned,
      r.stampsGiven,
      r.capped,
      r.needsManagerCode,
    ]).toEqual([5, 2, true, false]);
  });
});

describe("other rules", () => {
  it("leftover pounds are lost: £159.99 -> 1 stamp", () =>
    expect(previewVisit({ ...base, totalPence: 15999 }).stampsGiven).toBe(1));
  it("discounts floor at £0", () =>
    expect(
      previewVisit({ ...base, totalPence: 4000, items: [reward] }).paidPence,
    ).toBe(0));
  it("5 stamps needs no code", () =>
    expect(previewVisit({ ...base, totalPence: 40000 }).needsManagerCode).toBe(
      false,
    ));
  it("cap reached -> 0 stamps", () =>
    expect(
      previewVisit({ ...base, totalPence: 40000, stampsToday: 6 }).stampsGiven,
    ).toBe(0));
  it("personal offer used: £400 − £30 = £370 paid, no stamps", () => {
    const r = previewVisit({
      ...base,
      totalPence: 40000,
      items: [
        { label: "Friends and family", valuePence: 3000, noStamps: true },
      ],
    });
    expect([
      r.paidPence,
      r.stampsEarned,
      r.stampsGiven,
      r.noStampsOffer,
    ]).toEqual([37000, 0, 0, true]);
  });
});

describe("parsePounds", () => {
  it.each([
    ["200", 20000],
    ["£200", 20000],
    ["200.5", 20050],
    ["£1,234.56", 123456],
    ["0", 0],
  ])("%s -> %d pence", (input, pence) =>
    expect(parsePounds(input)).toBe(pence),
  );
  it.each(["", "abc", "12.345", "-5"])("rejects %j", (input) =>
    expect(parsePounds(input)).toBeNull(),
  );
});
