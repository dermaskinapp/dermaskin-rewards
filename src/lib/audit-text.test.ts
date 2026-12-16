import { describe, expect, it } from "vitest";
import { auditSummary, auditTitle } from "./audit-text";

describe("audit log wording", () => {
  it("describes a capped visit with the manager code", () => {
    expect(
      auditSummary({
        action: "visit_recorded",
        reason: null,
        managerCodeUsed: true,
        details: {
          total_pence: 52000,
          discount_pence: 0,
          paid_pence: 52000,
          stamps_earned: 6,
          stamps_given: 6,
        },
      }),
    ).toBe("£520 → paid £520 · 6 stamps · manager code used");
    expect(
      auditSummary({
        action: "visit_recorded",
        reason: null,
        managerCodeUsed: false,
        details: {
          total_pence: 40000,
          discount_pence: 5000,
          paid_pence: 35000,
          stamps_earned: 4,
          stamps_given: 2,
        },
      }),
    ).toBe("£400 − £50 → paid £350 · 2 stamps · daily limit (earned 4)");
  });

  it("describes refunds, removals and transfers", () => {
    expect(
      auditSummary({
        action: "visit_refunded",
        reason: "x",
        managerCodeUsed: false,
        details: { stamps_removed: 4, items_restored: 1 },
      }),
    ).toBe("4 stamps removed · 1 redeemed item(s) given back");
    expect(
      auditSummary({
        action: "stamps_removed",
        reason: "x",
        managerCodeUsed: false,
        details: { stamps: 1 },
      }),
    ).toBe("1 stamp removed");
    expect(
      auditSummary({
        action: "paper_transfer",
        reason: "x",
        managerCodeUsed: true,
        details: { stamps: 7, rewards_issued: 1 },
      }),
    ).toBe("7 stamps added from paper · £50 reward issued · manager code used");
    expect(
      auditSummary({
        action: "reward_absorbed",
        reason: "x",
        managerCodeUsed: false,
        details: { value_pence: 5000, card_number: 1 },
      }),
    ).toBe("£50, card 1");
  });

  it("describes a personal offer", () => {
    const e = {
      action: "custom_offer_sent",
      details: { name: "Friends and family", value_pence: 3000 },
    };
    expect(auditTitle(e.action)).toBe("Personal offer sent");
    expect(auditSummary(e as never)).toContain(
      "Friends and family (£30), no stamps when used",
    );
  });
  it("describes offers sent and settings changed", () => {
    expect(
      auditSummary({
        action: "offers_sent",
        reason: null,
        managerCodeUsed: false,
        details: {
          name: "Birthday treat",
          value_pence: 2500,
          sent: 12,
          skipped: 1,
        },
      }),
    ).toBe("Birthday treat (£25) to 12 · 1 skipped");
    expect(
      auditSummary({
        action: "offer_template_changed",
        reason: null,
        managerCodeUsed: false,
        details: {
          template: "birthday",
          before: {
            name: "A",
            message: "m",
            value_pence: 2500,
            activate_days: 14,
            use_days: 28,
          },
          after: {
            name: "A",
            message: "m",
            value_pence: 3000,
            activate_days: 14,
            use_days: 21,
          },
        },
      }),
    ).toBe("birthday: £25 → £30, use within 21 days");
  });

  it("names every action in plain English, and never hides unknown ones", () => {
    expect(auditTitle("visit_refunded")).toBe("Visit refunded");
    expect(auditTitle("something_new")).toBe("something new");
  });
});
