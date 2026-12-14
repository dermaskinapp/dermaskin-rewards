// All money is handled as whole pence (integers) to avoid rounding errors.

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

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
