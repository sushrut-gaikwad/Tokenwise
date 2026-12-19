"use client";

import { useEffect, useRef, useState } from "react";
import type { LeadIntent } from "@/domain";
import type { ReportPayload } from "@/engine";
import { HeadlineNumbers } from "./HeadlineNumbers";
import { LeadCapture } from "./LeadCapture";
import { LeverChart } from "./LeverChart";
import { LineResultCard } from "./LineResultCard";
import type { ReportActions } from "./report-actions";
import { SavingsCallout } from "./SavingsCallout";
import { ShareReport } from "./ShareReport";
import { SourcesAndAssumptions } from "./SourcesAndAssumptions";
import { savingsBand } from "./view-model";

interface ResultsViewProps {
  payload: ReportPayload;
  actions: ReportActions;
  heading?: string;
  description?: string;
  /** Move focus to the heading when the results appear (after a calculation). */
  focusOnMount?: boolean;
}

/** Results page. Renders the engine's report as-is; nothing is recalculated here. */
export function ResultsView({
  payload,
  actions,
  heading = "Your results",
  description = "Based on the workload above. Change the form and recalculate to update.",
  focusOnMount = true,
}: ResultsViewProps) {
  const { report, sources } = payload;
  const band = savingsBand(report);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const leadSectionRef = useRef<HTMLElement>(null);
  const [leadIntent, setLeadIntent] = useState<LeadIntent>("save_report");

  // Move focus to the new results so keyboard and screen-reader users land on them.
  useEffect(() => {
    if (focusOnMount) headingRef.current?.focus();
  }, [payload, focusOnMount]);

  const requestConsultation = () => {
    setLeadIntent("consultation");
    leadSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    requestAnimationFrame(() => emailRef.current?.focus({ preventScroll: true }));
  };

  return (
    <section aria-labelledby="results-heading" className="space-y-6">
      <div>
        <h2 id="results-heading" ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-zinc-900 focus:outline-none sm:text-3xl">
          {heading}
        </h2>
        <p className="mt-1 text-sm text-zinc-700">{description}</p>
      </div>

      <HeadlineNumbers report={report} />
      <SavingsCallout band={band} report={report} actions={actions} onRequestConsultation={requestConsultation} />
      <LeverChart levers={report.totals.leverSavingsMonthlyUsd} />

      <div className="space-y-4">
        <h3 className="text-xl font-semibold text-zinc-900">Recommendations by workload</h3>
        {report.lines.map((line, index) => (
          <LineResultCard key={line.lineId} line={line} index={index} />
        ))}
      </div>

      <SourcesAndAssumptions report={report} sources={sources} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
        <section ref={leadSectionRef} aria-labelledby="lead-heading" className="rounded-lg border border-zinc-200 bg-white p-4 sm:p-6">
          <h3 id="lead-heading" className="text-base font-semibold text-zinc-900">
            {leadIntent === "consultation" ? "Talk to Meterline about these savings" : "Email me this report"}
          </h3>
          <p className="mt-1 text-sm text-zinc-700">
            {leadIntent === "consultation"
              ? "Leave your details and Meterline will get in touch to arrange a call."
              : "Get a link to this report in your inbox."}
          </p>
          <div className="mt-3">
            <LeadCapture
              ref={emailRef}
              intent={leadIntent}
              actions={actions}
              submitLabel={leadIntent === "consultation" ? "Request a call" : "Email me the report"}
            />
          </div>
        </section>
        <ShareReport actions={actions} />
      </div>
    </section>
  );
}
