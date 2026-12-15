import { describe, expect, it } from "vitest";
import { auditSummary, auditTitle } from "./audit-text";

describe("audit log wording", () => {
  it("describes a capped visit with the manager code", () => {
    expect(
      auditSummary({
        action: "visit_recorded",
        reason: null,
        managerCodeUsed: true,
        details: { total_pence: 52000, discount_pence: 0, paid_pence: 52000, stamps_earned: 6, stamps_given: 6 },
      }),
    ).toBe("£520 → paid £520 · 6 stamps · manager code used");
    expect(
      auditSummary({
        action: "visit_recorded",
        reason: null,
        managerCodeUsed: false,
        details: { total_pence: 40000, discount_pence: 5000, paid_pence: 35000, stamps_earned: 4, stamps_given: 2 },
      }),
    ).toBe("£400 − £50 → paid £350 · 2 stamps · daily limit (earned 4)");
  });

  it("describes refunds, removals and transfers", () => {
    expect(auditSummary({ action: "visit_refunded", reason: "x", managerCodeUsed: false, details: { stamps_removed: 4, items_restored: 1 } }))
      .toBe("4 stamps removed · 1 redeemed item(s) given back");
    expect(auditSummary({ action: "stamps_removed", reason: "x", managerCodeUsed: false, details: { stamps: 1 } })).toBe("1 stamp removed");
    expect(auditSummary({ action: "paper_transfer", reason: "x", managerCodeUsed: true, details: { stamps: 7, rewards_issued: 1 } }))
      .toBe("7 stamps added from paper · £50 reward issued · manager code used");
    expect(auditSummary({ action: "reward_absorbed", reason: "x", managerCodeUsed: false, details: { value_pence: 5000, card_number: 1 } }))
      .toBe("£50, card 1");
  });

  it("names every action in plain English, and never hides unknown ones", () => {
    expect(auditTitle("visit_refunded")).toBe("Visit refunded");
    expect(auditTitle("something_new")).toBe("something new");
  });
});
