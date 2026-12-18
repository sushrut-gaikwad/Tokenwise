import type { OptimisationReport } from "@/engine";
import { formatPercent, formatUsd } from "./format";
import { savingsShare } from "./view-model";

function StatTile({ label, value, note, emphasis = false }: { label: string; value: string; note?: string; emphasis?: boolean }) {
  return (
    <div className={`rounded-lg border p-4 ${emphasis ? "border-teal-700 bg-teal-50" : "border-zinc-200 bg-white"}`}>
      <dt className="text-sm text-zinc-700">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">{value}</dd>
      {note ? <dd className="mt-1 text-xs text-zinc-600">{note}</dd> : null}
    </div>
  );
}

/** Headline figures, all read from the report totals. Provider savings exclude the commitment. */
export function HeadlineNumbers({ report }: { report: OptimisationReport }) {
  const t = report.totals;
  const share = savingsShare(t.baselineMonthlyUsd, t.savingsMonthlyUsd.beforeCommitment);
  const commitmentMonthly = t.leverSavingsMonthlyUsd.commitment;

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Current monthly spend" value={formatUsd(t.baselineMonthlyUsd)} note="At list price, no caching or batch" />
        <StatTile label="Optimised monthly spend" value={formatUsd(t.optimisedMonthlyUsd.beforeCommitment)} note="With provider pricing levers" />
        <StatTile label="Annual savings" value={formatUsd(t.savingsAnnualUsd.beforeCommitment)} note="Provider savings × 12" emphasis />
        <StatTile label="Savings" value={share === null ? "—" : formatPercent(share)} note="Of current spend" />
      </dl>
      <p className="rounded-lg border border-dashed border-zinc-400 bg-white p-3 text-sm text-zinc-800">
        <span className="font-semibold">With Meterline committed capacity (hypothetical 20% off):</span>{" "}
        {formatUsd(t.optimisedMonthlyUsd.afterCommitment)} a month, a further {formatUsd(commitmentMonthly)} a month (
        {formatUsd(t.savingsAnnualUsd.afterCommitment)} a year in total). This discount is an assumption, not a provider
        price, and is kept separate from the figures above.
      </p>
    </div>
  );
}
