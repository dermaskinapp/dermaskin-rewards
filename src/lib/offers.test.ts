import { describe, expect, it } from "vitest";
import {
  groupOffers,
  offerState,
  offerWordingProblem,
  type PatientOffer,
} from "./offers";

describe("offer wording (CAP Code 12.12)", () => {
  it("allows treatment-neutral wording", () => {
    expect(
      offerWordingProblem(
        "Happy birthday from everyone at Dermaskin! Here's £25 off your next visit.",
      ),
    ).toBeNull();
    expect(offerWordingProblem("£20 off a detox facial")).toBeNull();
  });
  it.each([
    "£25 off Botox",
    "botox",
    "Anti-wrinkle special",
    "wrinkle-relaxing treatments",
    "Tox top-up",
    "Azzalure",
    "prescription treatments",
    "a quick jab",
    "injectables offer",
  ])("refuses %s", (text) => {
    expect(offerWordingProblem(text)).not.toBeNull();
  });
});

const now = new Date("2027-01-20T12:00:00Z");
const base: PatientOffer = {
  id: "1",
  name: "Birthday treat",
  message: "Happy birthday",
  valuePence: 2500,
  sentAt: "2027-01-10T12:00:00Z",
  activateBy: "2027-01-24T12:00:00Z",
  activatedAt: null,
  useBy: null,
  usedAt: null,
  withdrawnAt: null,
};

describe("offer states", () => {
  it("is available until the activate-by date, then lapses", () => {
    expect(offerState(base, now)).toBe("available");
    expect(
      offerState({ ...base, activateBy: "2027-01-19T12:00:00Z" }, now),
    ).toBe("lapsed");
  });
  it("is active for 28 days after activation, then expires", () => {
    const active = {
      ...base,
      activatedAt: "2027-01-11T12:00:00Z",
      useBy: "2027-02-08T12:00:00Z",
    };
    expect(offerState(active, now)).toBe("active");
    expect(offerState(active, new Date("2027-02-09T00:00:00Z"))).toBe(
      "expired",
    );
  });
  it("used beats everything", () => {
    expect(
      offerState(
        {
          ...base,
          activatedAt: base.sentAt,
          useBy: "2027-02-08T12:00:00Z",
          usedAt: "2027-01-15T10:00:00Z",
        },
        now,
      ),
    ).toBe("used");
  });
  it("groups into available, active and recent past", () => {
    const old = { ...base, id: "old", activateBy: "2026-06-01T00:00:00Z" };
    const g = groupOffers(
      [
        base,
        {
          ...base,
          id: "2",
          activatedAt: base.sentAt,
          useBy: "2027-02-08T12:00:00Z",
        },
        { ...base, id: "3", activateBy: "2027-01-15T00:00:00Z" },
        old,
      ],
      now,
    );
    expect(g.available.map((o) => o.id)).toEqual(["1"]);
    expect(g.active.map((o) => o.id)).toEqual(["2"]);
    expect(g.past.map((o) => [o.id, o.state])).toEqual([["3", "lapsed"]]);
  });
});
