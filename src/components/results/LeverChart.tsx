import { useId } from "react";
import type { LeverSavings } from "@/engine";
import { formatUsd } from "./format";
import { LEVER_LABELS, PROVIDER_LEVERS } from "./view-model";

/**
 * Incremental monthly savings by lever, in the order the engine applies them. Single series,
 * one hue (reference palette blue), horizontal bars ≤ 24px with a 4px rounded data end, value
 * at the tip in text colour. The hypothetical commitment discount is a separate, hatched block.
 * Every value is also in the table view.
 */

const BAR_COLOR = "#257de0";
const HATCH = `repeating-linear-gradient(135deg, ${BAR_COLOR} 0 3px, #cce3fd 3px 6px)`;

interface BarRowProps {
  label: string;
  description: string;
  value: number;
  max: number;
  hatched?: boolean;
}

function BarRow({ label, description, value, max, hatched = false }: BarRowProps) {
  const tooltipId = useId();
  const width = max > 0 ? Math.max(0, value) / max : 0;
  const valueText = `${formatUsd(value)} a month`;
  return (
    <li className="grid grid-cols-1 gap-1 sm:grid-cols-[11rem_1fr] sm:items-center sm:gap-3">
      <span className="text-sm text-zinc-800">{label}</span>
      <div
        tabIndex={0}
        aria-label={`${label}: ${valueText}`}
        aria-describedby={tooltipId}
        className="group relative flex h-8 items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800"
      >
        <div
          aria-hidden="true"
          className="h-5 rounded-r-[4px] transition-[filter] group-hover:brightness-110 group-focus-visible:brightness-110"
          // Bars scale within the space left after the value label, so the label never overflows.
          style={{ width: `calc((100% - 6rem) * ${width})`, minWidth: value > 0 ? 2 : 0, background: hatched ? HATCH : BAR_COLOR }}
        />
        <span aria-hidden="true" className="ml-2 whitespace-nowrap text-sm font-medium tabular-nums text-zinc-900">
          {formatUsd(value)}
        </span>
        <span
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 hidden w-64 rounded-md bg-zinc-900 px-3 py-2 text-xs text-white shadow-lg group-hover:block group-focus-visible:block"
        >
          <span className="block font-semibold">
            {label}: {valueText}
          </span>
          {description}
        </span>
      </div>
    </li>
  );
}

export function LeverChart({ levers }: { levers: LeverSavings }) {
  const headingId = useId();
  const max = Math.max(...PROVIDER_LEVERS.map((k) => levers[k]), levers.commitment, 0);

  return (
    <figure aria-labelledby={headingId} className="rounded-lg border border-zinc-200 bg-white p-4 sm:p-6">
      <figcaption id={headingId}>
        <span className="block text-base font-semibold text-zinc-900">Monthly savings by lever</span>
        <span className="mt-1 block text-sm text-zinc-700">
          Each lever is measured after the ones above it, so the bars add up to the total without double counting.
        </span>
      </figcaption>

      <ol className="mt-4 space-y-2">
        {PROVIDER_LEVERS.map((key) => (
          <BarRow key={key} label={LEVER_LABELS[key].label} description={LEVER_LABELS[key].description} value={levers[key]} max={max} />
        ))}
      </ol>

      <div className="mt-4 border-t border-zinc-200 pt-3">
        <p className="text-xs font-medium tracking-wide text-zinc-600 uppercase">Hypothetical, on top of provider savings</p>
        <ol className="mt-2">
          <BarRow
            label={LEVER_LABELS.commitment.label}
            description={LEVER_LABELS.commitment.description}
            value={levers.commitment}
            max={max}
            hatched
          />
        </ol>
      </div>

      {levers.downgrade < 0 ? (
        <p className="mt-3 text-sm text-zinc-700">
          The recommended model has a higher list price ({formatUsd(levers.downgrade)}), which caching and batch pricing
          more than offset.
        </p>
      ) : null}

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-teal-900 underline">View as a table</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">Monthly savings by lever</caption>
          <thead>
            <tr className="border-b border-zinc-300">
              <th scope="col" className="py-1 pr-4 font-medium">Lever</th>
              <th scope="col" className="py-1 text-right font-medium">Monthly saving</th>
            </tr>
          </thead>
          <tbody>
            {[...PROVIDER_LEVERS, "commitment" as const].map((key) => (
              <tr key={key} className="border-b border-zinc-100">
                <th scope="row" className="py-1 pr-4 font-normal">
                  {LEVER_LABELS[key].label}
                  {key === "commitment" ? " (hypothetical)" : ""}
                </th>
                <td className="py-1 text-right tabular-nums">{formatUsd(levers[key])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
