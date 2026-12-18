/**
 * Display formatting. The engine keeps full precision; rounding happens only here, at the edge.
 */

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** $12,345 for large amounts, $12.34 below $100, "under $0.01" for tiny non-zero amounts. */
export function formatUsd(amount: number): string {
  const abs = Math.abs(amount);
  if (abs === 0) return "$0";
  if (abs < 0.005) return amount < 0 ? "−under $0.01" : "under $0.01";
  const text = abs >= 100 ? usd0.format(abs) : usd2.format(abs);
  return amount < 0 ? `−${text}` : text;
}

/** At most one decimal, e.g. 0.4567 → "45.7%", 1 → "100%". */
export function formatPercent(fraction: number): string {
  return `${(fraction * 100).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
}

const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export function formatCount(value: number): string {
  return integer.format(value);
}

/** ISO date (YYYY-MM-DD) → "17 Dec 2026", independent of the viewer's timezone. */
export function formatIsoDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
