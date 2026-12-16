import { describe, expect, it } from "vitest";
import { cardProgress } from "./card";

describe("card progress", () => {
  it("new patient", () =>
    expect(cardProgress(0)).toEqual({
      onCard: 0,
      toGo: 10,
      completedCards: 0,
    }));
  it("part-way", () =>
    expect(cardProgress(4)).toEqual({ onCard: 4, toGo: 6, completedCards: 0 }));
  it("exactly a full card starts a new one", () =>
    expect(cardProgress(10)).toEqual({
      onCard: 0,
      toGo: 10,
      completedCards: 1,
    }));
  it("8 + 4 = card complete, 2 on the new card", () =>
    expect(cardProgress(12)).toEqual({
      onCard: 2,
      toGo: 8,
      completedCards: 1,
    }));
});
