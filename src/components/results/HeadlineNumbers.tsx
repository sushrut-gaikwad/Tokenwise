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
        <StatTile label="Current monthly spend" value={formatUsd(t.baselineMonthlyUsd)} note="At list prices" />
        <StatTile label="Optimised monthly spend" value={formatUsd(t.optimisedMonthlyUsd.beforeCommitment)} />
        <StatTile label="Annual savings" value={formatUsd(t.savingsAnnualUsd.beforeCommitment)} emphasis />
        <StatTile label="Cost reduction" value={share === null ? "—" : formatPercent(share)} />
      </dl>
      <p className="text-sm text-zinc-600">
        With Meterline committed capacity (an assumed 20% off, not a provider price):{" "}
        <span className="font-medium text-zinc-900">{formatUsd(t.optimisedMonthlyUsd.afterCommitment)}/mo</span>, saving a
        further {formatUsd(commitmentMonthly)}/mo.
      </p>
    </div>
  );
}
