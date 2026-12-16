// Visit maths for the live breakdown on the reception screen.
// The database function record_visit applies the same rules and is the
// source of truth on Confirm; this copy only previews the result.

import { STAMPS_PER_CARD } from "./card";

export const PENCE_PER_STAMP = 8000; // £80
export const DAILY_STAMP_CAP = 6;
export const MAX_STAMPS_WITHOUT_CODE = 5;

export type RedeemItem = {
  label: string;
  valuePence: number;
  noStamps?: boolean;
};

export type VisitPreview = {
  totalPence: number;
  discountPence: number;
  paidPence: number;
  stampsEarned: number;
  /** A personal offer is being used, so this visit earns no stamps. */
  noStampsOffer: boolean;
  stampsAllowedToday: number;
  stampsGiven: number;
  capped: boolean;
  needsManagerCode: boolean;
  rewardsIssued: number;
  onCardAfter: number;
};

export function previewVisit(input: {
  totalPence: number;
  items: RedeemItem[];
  stampsToday: number;
  stampsTotal: number;
}): VisitPreview {
  const totalPence = Math.max(0, Math.round(input.totalPence));
  const discountPence = input.items.reduce((sum, i) => sum + i.valuePence, 0);
  const paidPence = Math.max(totalPence - discountPence, 0);
  const noStampsOffer = input.items.some((i) => i.noStamps);
  const stampsEarned = noStampsOffer
    ? 0
    : Math.floor(paidPence / PENCE_PER_STAMP);
  const stampsAllowedToday = Math.max(DAILY_STAMP_CAP - input.stampsToday, 0);
  const stampsGiven = Math.min(stampsEarned, stampsAllowedToday);
  const after = input.stampsTotal + stampsGiven;
  return {
    totalPence,
    discountPence,
    paidPence,
    stampsEarned,
    noStampsOffer,
    stampsAllowedToday,
    stampsGiven,
    capped: stampsGiven < stampsEarned,
    needsManagerCode: stampsGiven > MAX_STAMPS_WITHOUT_CODE,
    rewardsIssued:
      Math.floor(after / STAMPS_PER_CARD) -
      Math.floor(input.stampsTotal / STAMPS_PER_CARD),
    onCardAfter: after % STAMPS_PER_CARD,
  };
}

/** "£200.50" or "200.5" or "200" -> pence; null if not a valid amount. */
export function parsePounds(input: string): number | null {
  const cleaned = input.replace(/[£,\s]/g, "");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}
