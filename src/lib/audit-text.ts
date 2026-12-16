import { formatPence } from "./money";

// Plain-English wording for audit log entries (shown on the manager's audit
// log screen). Unknown actions fall back to the raw name so nothing is hidden.

export type AuditEntry = {
  action: string;
  reason: string | null;
  managerCodeUsed: boolean;
  details: Record<string, unknown>;
};

const titles: Record<string, string> = {
  visit_recorded: "Visit recorded",
  visit_refunded: "Visit refunded",
  stamps_removed: "Stamps removed",
  paper_transfer: "Paper card transferred",
  reward_withdrawn: "£50 reward withdrawn",
  reward_absorbed: "£50 reward absorbed by the clinic",
  voucher_withdrawn: "Thank-you voucher withdrawn",
  voucher_absorbed: "Thank-you voucher absorbed by the clinic",
  manager_code_changed: "Manager code changed",
  manager_code_failed: "Wrong manager code entered",
  offers_sent: "Offers approved and sent",
  custom_offer_sent: "Personal offer sent",
  offer_template_changed: "Offer settings changed",
  staff_added: "Staff login added",
  staff_changed: "Staff login changed",
  staff_removed: "Staff login removed",
  site_added: "Site added",
  site_changed: "Site details changed",
  account_deleted: "Patient account deleted",
};

export const auditActions = Object.keys(titles);

export function auditTitle(action: string): string {
  return titles[action] ?? action.replace(/_/g, " ");
}

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));
const stamps = (n: number) => `${n} ${n === 1 ? "stamp" : "stamps"}`;
const money = (v: unknown) => formatPence(Math.round(num(v)));

export function auditSummary(e: AuditEntry): string {
  const d = e.details ?? {};
  const parts: string[] = [];
  switch (e.action) {
    case "visit_recorded": {
      const discount = num(d.discount_pence);
      parts.push(
        `${money(d.total_pence)}${discount ? ` − ${money(discount)}` : ""} → paid ${money(d.paid_pence)} · ${stamps(num(d.stamps_given))}`,
      );
      if (num(d.stamps_given) < num(d.stamps_earned))
        parts.push(`daily limit (earned ${num(d.stamps_earned)})`);
      if (num(d.rewards_issued))
        parts.push(
          `£50 reward issued${num(d.rewards_issued) > 1 ? ` ×${num(d.rewards_issued)}` : ""}`,
        );
      if (d.thank_you_voucher_issued)
        parts.push("referrer's £20 thank-you sent");
      break;
    }
    case "visit_refunded":
      parts.push(`${stamps(num(d.stamps_removed))} removed`);
      if (num(d.items_restored))
        parts.push(`${num(d.items_restored)} redeemed item(s) given back`);
      break;
    case "stamps_removed":
      parts.push(`${stamps(num(d.stamps))} removed`);
      break;
    case "paper_transfer":
      parts.push(`${stamps(num(d.stamps))} added from paper`);
      if (num(d.rewards_issued)) parts.push("£50 reward issued");
      break;
    case "reward_withdrawn":
    case "reward_absorbed":
      parts.push(`${money(d.value_pence)}, card ${num(d.card_number)}`);
      break;
    case "voucher_withdrawn":
    case "voucher_absorbed":
      parts.push(money(d.value_pence));
      break;
    case "offers_sent":
      parts.push(
        `${String(d.name ?? "Offer")} (${money(d.value_pence)}) to ${num(d.sent)}`,
      );
      if (num(d.skipped)) parts.push(`${num(d.skipped)} skipped`);
      break;
    case "custom_offer_sent":
      parts.push(
        `${String(d.name ?? "Personal offer")} (${money(d.value_pence)}), no stamps when used`,
      );
      break;
    case "offer_template_changed": {
      const before = (d.before ?? {}) as Record<string, unknown>;
      const after = (d.after ?? {}) as Record<string, unknown>;
      const changes: string[] = [];
      if (before.name !== after.name)
        changes.push(`name "${String(after.name)}"`);
      if (before.message !== after.message) changes.push("message");
      if (before.value_pence !== after.value_pence)
        changes.push(
          `${money(before.value_pence)} → ${money(after.value_pence)}`,
        );
      if (before.activate_days !== after.activate_days)
        changes.push(`activate within ${num(after.activate_days)} days`);
      if (before.use_days !== after.use_days)
        changes.push(`use within ${num(after.use_days)} days`);
      parts.push(
        `${String(d.template ?? "")}: ${changes.join(", ") || "no change"}`,
      );
      break;
    }
    case "staff_added":
      parts.push(`${String(d.name)} (${String(d.email)}, ${String(d.role)})`);
      break;
    case "staff_changed":
    case "staff_removed": {
      const after = (d.after ?? {}) as Record<string, unknown>;
      parts.push(
        `${String(after.name)} (${String(after.email)}, ${String(after.role)}${after.active ? "" : ", removed"})`,
      );
      break;
    }
    case "site_added":
      parts.push(String(d.name));
      break;
    case "site_changed": {
      const after = (d.after ?? {}) as Record<string, unknown>;
      parts.push(
        `${String(after.name)}${after.active === false ? " (closed)" : ""}`,
      );
      break;
    }
    case "account_deleted":
      parts.push(
        d.source === "retention"
          ? "no visit or sign-in for 3 years"
          : "deleted by the patient",
      );
      break;
  }
  if (e.managerCodeUsed) parts.push("manager code used");
  return parts.join(" · ");
}
