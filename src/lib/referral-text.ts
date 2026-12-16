// Referral wording and status, shared by the Refer screen and its tests.

export const REFERRAL_VALUE_PENCE = 2000;

/** The message friends receive. Treatment-neutral (CAP Code 12.12). */
export function inviteMessage(link: string): string {
  return (
    "I collect rewards at Dermaskin Clinic. Join with my link and get a £20 welcome coupon " +
    `for your first treatment of £120 or more: ${link}`
  );
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export type VoucherFacts = {
  usedAt: string | null;
  withdrawnAt: string | null;
  expiresAt: string;
} | null;

export type FriendStatus = "waiting" | "earned" | "refunded" | "expired";

/**
 * Where a referral stands, from the friend's welcome coupon and the
 * referrer's thank-you voucher (if one was issued).
 */
export function friendStatus(
  welcome: VoucherFacts,
  thankYou: VoucherFacts,
  now = new Date(),
): FriendStatus {
  if (thankYou) return thankYou.withdrawnAt ? "refunded" : "earned";
  if (
    welcome &&
    !welcome.usedAt &&
    (welcome.withdrawnAt || new Date(welcome.expiresAt) <= now)
  )
    return "expired";
  return "waiting";
}

export const friendStatusText: Record<FriendStatus, string> = {
  waiting: "Joined. You get £20 when they use their welcome coupon.",
  earned: "Visited. You earned a £20 thank-you voucher.",
  refunded: "Their visit was refunded, so the thank-you voucher was withdrawn.",
  expired: "Their welcome coupon expired before they used it.",
};
