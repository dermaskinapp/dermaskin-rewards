// Offer rules shared by the staff and patient screens. The database makes the
// final decision (see supabase/migrations/20261219000100_offers.sql); these
// give instant feedback and group offers for display.

// CAP Code rule 12.12: offers must never name or imply Botox or any
// prescription-only medicine. Keep in step with private.offer_wording_ok.
const BLOCKED =
  /\b(botox\w*|botulinum|toxins?|tox|anti-?wrinkles?|wrinkle[- ]?(injections?|relax\w*)|dysport|azzalure|bocouture|xeomin|letybo|relfydess|alluzience|prescriptions?|poms?|prescription-only|jabs?|injectables?)\b/i;

/** The first word that is not allowed in offer wording, or null if it's fine. */
export function offerWordingProblem(text: string): string | null {
  return BLOCKED.exec(text)?.[0] ?? null;
}

export type OfferTemplateKey = "birthday" | "seasonal" | "winback";

export const OFFER_LISTS: { key: OfferTemplateKey; who: string }[] = [
  {
    key: "birthday",
    who: "Opted-in patients with a birthday this month (once a year).",
  },
  {
    key: "winback",
    who: "Opted-in patients whose last visit was 6 or more months ago.",
  },
  {
    key: "seasonal",
    who: "All opted-in patients. The manager chooses when to send it.",
  },
];

export type PatientOffer = {
  id: string;
  name: string;
  message: string;
  valuePence: number;
  sentAt: string;
  activateBy: string;
  activatedAt: string | null;
  useBy: string | null;
  usedAt: string | null;
  withdrawnAt: string | null;
  /** Personal offer: the visit it is used on earns no stamps. */
  noStamps?: boolean;
};

export type OfferState =
  | "available"
  | "active"
  | "used"
  | "lapsed"
  | "expired"
  | "withdrawn";

export function offerState(o: PatientOffer, now = new Date()): OfferState {
  if (o.withdrawnAt) return "withdrawn";
  if (o.usedAt) return "used";
  if (!o.activatedAt)
    return new Date(o.activateBy) > now ? "available" : "lapsed";
  return o.useBy && new Date(o.useBy) > now ? "active" : "expired";
}

const PAST_DAYS = 90;

/** Splits a patient's offers into the three groups on the Offers screen. */
export function groupOffers(offers: PatientOffer[], now = new Date()) {
  const available: PatientOffer[] = [];
  const active: PatientOffer[] = [];
  const past: (PatientOffer & { state: OfferState; endedAt: string })[] = [];
  const cutoff = now.getTime() - PAST_DAYS * 86_400_000;
  for (const o of offers) {
    const state = offerState(o, now);
    if (state === "available") available.push(o);
    else if (state === "active") active.push(o);
    else {
      const endedAt =
        state === "used"
          ? o.usedAt!
          : state === "lapsed"
            ? o.activateBy
            : state === "expired"
              ? o.useBy!
              : o.withdrawnAt!;
      if (new Date(endedAt).getTime() >= cutoff)
        past.push({ ...o, state, endedAt });
    }
  }
  available.sort((a, b) => a.activateBy.localeCompare(b.activateBy));
  active.sort((a, b) => (a.useBy ?? "").localeCompare(b.useBy ?? ""));
  past.sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  return { available, active, past };
}
