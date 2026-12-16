// Emergency screen wording: the ONE place to edit it.
// Awaiting clinical sign-off (BUILD_BRIEF section 5). Change the text here and
// redeploy; nothing else needs to change.

export const EMERGENCY = {
  title: "Emergency",
  intro:
    "If you have a problem after a treatment at Dermaskin, call our emergency line.",
  callLabel: "Call the emergency line",
  /** Always shown. */
  always: "For any serious complication, call 999 or go to A&E.",
  /** Shown only at night (see NIGHT below). */
  night: "In an emergency, if you cannot get through to us, please ring 111.",
};

/** UK time window for the night message: from 23:00 until 07:00. */
export const NIGHT = { startHour: 23, endHour: 7 };

/** Hour of the day (0-23) in the UK, allowing for BST. */
export function ukHour(at: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/London",
    }).format(at),
  );
}

export function isNightUK(at: Date = new Date()): boolean {
  const h = ukHour(at);
  return h >= NIGHT.startHour || h < NIGHT.endHour;
}
