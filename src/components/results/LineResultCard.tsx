import { useId } from "react";
import { QUALITY_REQUIREMENT_LABELS, TASK_TYPE_LABELS } from "@/domain";
import type { LineResult, ModelOptionResult, TierBasis } from "@/engine";
import { formatPercent, formatUsd } from "./format";
import { LEVER_LABELS, PROVIDER_LEVERS, allocationSummary, lineTitle, savingsShare, splitLineWarnings } from "./view-model";

const BASIS_TEXT: Record<TierBasis, string> = {
  benchmark: "task benchmark",
  "proxy-benchmark": "general index (proxy)",
  "provider-doc": "provider docs",
};

function TierCell({ option }: { option: ModelOptionResult }) {
  if (!option.tier) return <span className="text-zinc-600">Not rated</span>;
  return (
    <span>
      <span className="font-medium capitalize">{option.tier}</span>
      {option.tierBasis ? <span className="block text-xs text-zinc-600">{BASIS_TEXT[option.tierBasis]}</span> : null}
    </span>
  );
}

function OptionsTable({ line }: { line: LineResult }) {
  const captionId = useId();
  const rows = [...line.topOptions, line.currentOption];
  return (
    <div role="region" aria-labelledby={captionId} tabIndex={0} className="overflow-x-auto rounded-md border border-zinc-200 focus-visible:outline-2 focus-visible:outline-teal-800">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption id={captionId} className="px-3 pt-3 text-left font-semibold text-zinc-900">
          Top rated options for {TASK_TYPE_LABELS[line.taskType].toLowerCase()}
          <span className="block text-xs font-normal text-zinc-600">
            Cost after caching and batch, before the hypothetical Meterline discount.
          </span>
        </caption>
        <thead className="bg-zinc-50 text-zinc-700">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Model</th>
            <th scope="col" className="px-3 py-2 font-medium">Quality tier</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Monthly cost</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">vs today</th>
            <th scope="col" className="px-3 py-2 font-medium">Trade-off</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((option) => (
            <tr key={`${option.providerId}/${option.modelId}/${option.isCurrent}`} className={`border-t border-zinc-200 ${option.isCurrent ? "bg-zinc-50" : ""}`}>
              <th scope="row" className="px-3 py-2 font-medium text-zinc-900">
                {option.displayName}
                {option.isCurrent ? <span className="block text-xs font-normal text-zinc-600">Your current model</span> : null}
              </th>
              <td className="px-3 py-2"><TierCell option={option} /></td>
              <td className="px-3 py-2 text-right tabular-nums">{formatUsd(option.optimisedMonthlyUsd)}</td>
              <td className="px-3 py-2 text-right tabular-nums">
                {option.savingsVsBaselineMonthlyUsd > 0 ? `saves ${formatUsd(option.savingsVsBaselineMonthlyUsd)}` : option.savingsVsBaselineMonthlyUsd < 0 ? `costs ${formatUsd(-option.savingsVsBaselineMonthlyUsd)} more` : "same"}
              </td>
              <td className="px-3 py-2 text-zinc-700">{option.tradeOff}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {line.topOptions.length === 0 ? (
        <p className="border-t border-zinc-200 px-3 py-2 text-sm text-zinc-700">
          No rated model meets this quality requirement for this task, so only your current model is listed.
        </p>
      ) : null}
    </div>
  );
}

export function LineResultCard({ line, index }: { line: LineResult; index: number }) {
  const headingId = useId();
  const { quality, other } = splitLineWarnings(line);
  const share = savingsShare(line.baselineMonthlyUsd, line.savingsBeforeCommitmentMonthlyUsd);
  const levers = PROVIDER_LEVERS.filter((key) => line.leverSavingsMonthlyUsd[key] !== 0);

  return (
    <article aria-labelledby={headingId} className="rounded-lg border border-zinc-300 bg-white p-4 shadow-sm sm:p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={headingId} className="text-lg font-semibold text-zinc-900">{lineTitle(line, index)}</h3>
        <p className="text-sm text-zinc-700">
          {line.current.displayName} · {TASK_TYPE_LABELS[line.taskType]} · {QUALITY_REQUIREMENT_LABELS[line.qualityRequirement]}
        </p>
      </header>

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-zinc-600">Today</dt>
          <dd className="text-xl font-semibold tabular-nums text-zinc-900">{formatUsd(line.baselineMonthlyUsd)}<span className="text-sm font-normal text-zinc-600">/mo</span></dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-600">Recommended</dt>
          <dd className="text-xl font-semibold tabular-nums text-zinc-900">{formatUsd(line.optimisedBeforeCommitmentMonthlyUsd)}<span className="text-sm font-normal text-zinc-600">/mo</span></dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-600">Saving</dt>
          <dd className="text-xl font-semibold tabular-nums text-teal-900">
            {formatUsd(line.savingsBeforeCommitmentMonthlyUsd)}
            <span className="text-sm font-normal text-zinc-600">/mo{share !== null && share > 0 ? ` (${formatPercent(share)})` : ""}</span>
          </dd>
        </div>
      </dl>

      <p className="mt-4 text-base text-zinc-900">{line.explanation}</p>

      <ul className="mt-2 space-y-1 text-sm text-zinc-700">
        {line.strategy.allocations.map((allocation) => {
          const details = allocationSummary(allocation);
          return (
            <li key={`${allocation.providerId}/${allocation.modelId}`}>
              {formatPercent(allocation.share)} of requests on {allocation.displayName}
              {details.length > 0 ? `: ${details.join("; ")}` : ""}
            </li>
          );
        })}
      </ul>

      {levers.length > 0 ? (
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {levers.map((key) => (
            <div key={key} className="flex gap-1">
              <dt className="text-zinc-700">{LEVER_LABELS[key].label}:</dt>
              <dd className="font-medium tabular-nums text-zinc-900">{formatUsd(line.leverSavingsMonthlyUsd[key])}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {quality.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {quality.map((warning) => (
            <li key={warning.code + warning.message} className="flex gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
              <span aria-hidden="true">⚠</span>
              <span><span className="sr-only">Quality note: </span>{warning.message}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4">
        <OptionsTable line={line} />
      </div>

      {other.length > 0 ? (
        <details className="mt-3 text-sm text-zinc-700">
          <summary className="cursor-pointer font-medium text-teal-900 underline">Pricing notes ({other.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {other.map((warning) => (
              <li key={warning.code + warning.message}>{warning.message}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </article>
  );
}
