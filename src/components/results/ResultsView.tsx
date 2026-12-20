import type { ReportPayload } from "@/engine";
import { FocusHeading } from "./FocusHeading";
import { HeadlineNumbers } from "./HeadlineNumbers";
import { LeadSection } from "./LeadSection";
import { LeverChart } from "./LeverChart";
import { LineResultCard } from "./LineResultCard";
import { ReportInteractionProvider, type ReportSource } from "./ReportInteraction";
import { SavingsCallout } from "./SavingsCallout";
import { ShareReport } from "./ShareReport";
import { SourcesAndAssumptions } from "./SourcesAndAssumptions";
import { savingsBand } from "./view-model";

interface ResultsViewProps {
  payload: ReportPayload;
  /** Where lead capture and sharing point: a saved report id, or the workload on this page. */
  source: ReportSource;
  heading?: string;
  description?: string;
  /** Move focus to the heading when the results appear (after a calculation). */
  focusOnMount?: boolean;
  /** The public link, when the report is already saved. */
  shareUrl?: string;
  /** Step number shown beside the heading in the calculator flow. */
  step?: number;
}

const HEADING_CLASS = "text-2xl font-bold text-zinc-900 focus:outline-none sm:text-3xl";

/**
 * Results dashboard. Renders the engine's report as-is; nothing is recalculated here.
 *
 * No "use client": on a saved report's page this renders on the server, and only the interactive
 * islands (savings callout, lead form, share panel, focus) are client components. Inside the
 * calculator, which is a client component, it renders on the client.
 */
export function ResultsView({
  payload,
  source,
  heading = "Your results",
  description = "Based on the workload above. Change the form and recalculate to update.",
  focusOnMount = true,
  shareUrl,
  step,
}: ResultsViewProps) {
  const { report, sources } = payload;

  return (
    <ReportInteractionProvider source={source}>
      <section aria-labelledby="results-heading" className="space-y-6">
        <div className="flex gap-3">
          {step ? (
            <span
              aria-hidden="true"
              className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-teal-800 text-sm font-semibold text-white"
            >
              {step}
            </span>
          ) : null}
          <div className="min-w-0">
          {focusOnMount ? (
            <FocusHeading id="results-heading" className={HEADING_CLASS}>{heading}</FocusHeading>
          ) : (
            <h2 id="results-heading" className={HEADING_CLASS}>{heading}</h2>
          )}
          <p className="mt-1 text-sm text-zinc-700">{description}</p>
          </div>
        </div>

        <HeadlineNumbers report={report} />
        <SavingsCallout band={savingsBand(report)} report={report} />
        <LeverChart levers={report.totals.leverSavingsMonthlyUsd} />

        <div className="space-y-4">
          <h3 className="text-xl font-semibold text-zinc-900">Recommendations by workload</h3>
          {report.lines.map((line, index) => (
            <LineResultCard key={line.lineId} line={line} index={index} />
          ))}
        </div>

        <SourcesAndAssumptions report={report} sources={sources} />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
          <LeadSection />
          <ShareReport {...(shareUrl ? { url: shareUrl } : {})} />
        </div>
      </section>
    </ReportInteractionProvider>
  );
}
