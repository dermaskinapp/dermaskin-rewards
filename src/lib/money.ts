// All money is handled as whole pence (integers) to avoid rounding errors.

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

/** 5000 -> "£50", 12550 -> "£125.50" */
export function formatPence(pence: number): string {
  if (!Number.isInteger(pence)) throw new Error("Amount must be whole pence");
  const text = gbp.format(pence / 100);
  return text.endsWith(".00") ? text.slice(0, -3) : text;
}

/** Calendar date in the UK (Europe/London) as YYYY-MM-DD. */
export function ukDate(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** The UTC instant a UK calendar day (YYYY-MM-DD) starts, allowing for BST. */
export function ukDayStart(date: string): string {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(Date.parse(`${date}T00:00:00Z`))
  ) {
    throw new Error("Date must be YYYY-MM-DD");
  }
  // London's offset at 00:00 UTC that day equals its offset at local midnight
  // (clocks change at 01:00 UTC, after both).
  const zone = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    timeZoneName: "longOffset",
  })
    .formatToParts(new Date(`${date}T00:00:00Z`))
    .find((p) => p.type === "timeZoneName")?.value;
  const offset = zone && zone !== "GMT" ? zone.replace("GMT", "") : "+00:00";
  return new Date(`${date}T00:00:00${offset}`).toISOString();
}

/** The day after a YYYY-MM-DD date. */
export function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
