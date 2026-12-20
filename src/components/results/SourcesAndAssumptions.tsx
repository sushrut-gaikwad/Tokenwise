import type { ReactNode } from "react";
import type { OptimisationReport, ReportSources } from "@/engine";
import { formatIsoDate, formatPercent } from "./format";

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-teal-900 underline focus-visible:outline-2 focus-visible:outline-teal-800">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** Where every number came from, and what the engine assumed. All read from the report. */
export function SourcesAndAssumptions({ report, sources }: { report: OptimisationReport; sources: ReportSources }) {
  const a = report.assumptions;
  return (
    <section aria-labelledby="results-sources-heading" className="rounded-lg border border-zinc-200 bg-white p-4 sm:p-6">
      <h3 id="results-sources-heading" className="text-base font-semibold text-zinc-900">Sources and assumptions</h3>
      <p className="mt-1 text-sm text-zinc-600">
        Calculated from published list prices (catalogue {report.catalogVersion}). No AI is used in the maths.
      </p>

      <details className="mt-4 text-sm">
      <summary className="cursor-pointer font-medium text-teal-900 underline">
        Assumptions ({report.warnings.length + 3})
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-700">
        {report.warnings.map((warning) => (
          <li key={warning.code}>{warning.message}</li>
        ))}
        <li>Routing share (if routing is used): a hypothetical {formatPercent(a.routingShare)} of requests, not measured.</li>
        <li>
          Cache hit rates are estimated from cache lifetimes over a {a.daysPerMonth}-day month and capped at{" "}
          {formatPercent(a.cacheHitRateCap)}; where a provider states no lifetime, {a.assumedCacheTtlMinutes} minutes is assumed.
        </li>
        <li>Meterline committed capacity: a hypothetical flat {formatPercent(a.commitmentDiscount)} off list price.</li>
      </ul>
      </details>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium text-teal-900 underline">
          Pricing sources ({sources.pricing.length})
        </summary>
        <ul className="mt-2 space-y-2">
          {sources.pricing.map((source) => (
            <li key={source.id} className="text-zinc-700">
              <ExternalLink href={source.url}>{source.url}</ExternalLink>
              <span className="block text-xs text-zinc-600">
                Checked {formatIsoDate(source.checkedOn)} · used for {source.models.join(", ")}
              </span>
            </li>
          ))}
        </ul>
      </details>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium text-teal-900 underline">
          Quality rating sources ({sources.ratings.length})
        </summary>
        {sources.ratings.length === 0 ? (
          <p className="mt-2 text-zinc-700">No rated models appear in this report.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {sources.ratings.map((source) => (
              <li key={source.url} className="text-zinc-700">
                <ExternalLink href={source.url}>{source.url}</ExternalLink>
                <span className="block text-xs text-zinc-600">
                  {source.checkedOn ? `Checked ${formatIsoDate(source.checkedOn)} · ` : ""}
                  {source.ratings.join("; ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
