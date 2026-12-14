export const STAMPS_PER_CARD = 10;

/** Where a patient is on their current card, from their lifetime stamp total. */
export function cardProgress(stampsTotal: number) {
  const onCard = stampsTotal % STAMPS_PER_CARD;
  return {
    onCard,
    toGo: STAMPS_PER_CARD - onCard,
    completedCards: Math.floor(stampsTotal / STAMPS_PER_CARD),
  };
}
