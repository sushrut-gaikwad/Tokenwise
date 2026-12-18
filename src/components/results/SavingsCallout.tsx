"use client";

import type { OptimisationReport } from "@/engine";
import { formatUsd } from "./format";
import { LeadCapture } from "./LeadCapture";
import type { ReportActions } from "./report-actions";
import type { SavingsBand } from "./view-model";

interface SavingsCalloutProps {
  band: SavingsBand;
  report: OptimisationReport;
  actions: ReportActions;
  onRequestConsultation: () => void;
}

/**
 * High savings (> $1,000/month): a prominent Meterline consultation call to action.
 * Low (< $50/month) or already efficient: an honest message and a price-drop alert signup.
 * Thresholds use provider savings only, never the hypothetical commitment discount.
 */
export function SavingsCallout({ band, report, actions, onRequestConsultation }: SavingsCalloutProps) {
  const monthly = report.totals.savingsMonthlyUsd.beforeCommitment;
  const annual = report.totals.savingsAnnualUsd.beforeCommitment;

  if (band === "high") {
    return (
      <section aria-labelledby="meterline-cta-heading" className="rounded-xl bg-teal-900 p-5 text-white shadow-md sm:p-7">
        <h3 id="meterline-cta-heading" className="text-xl font-semibold sm:text-2xl">
          You could save {formatUsd(annual)} a year. Want help capturing it?
        </h3>
        <p className="mt-2 max-w-2xl text-teal-50">
          Meterline sells committed-use LLM capacity at a discount and runs a routing gateway that sends each request to
          the cheapest model that can handle it. A short call can tell you how much of the {formatUsd(monthly)} a month
          you can realistically capture, and what committed capacity would add.
        </p>
        <button
          type="button"
          onClick={onRequestConsultation}
          className="mt-4 rounded-md bg-white px-5 py-2.5 text-base font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Talk to Meterline
        </button>
      </section>
    );
  }

  if (band === "low" || band === "efficient") {
    return (
      <section aria-labelledby="efficient-heading" className="rounded-lg border border-zinc-300 bg-white p-4 sm:p-6">
        <h3 id="efficient-heading" className="text-lg font-semibold text-zinc-900">
          {band === "efficient" ? "Your setup is already efficient" : "Your setup is already close to efficient"}
        </h3>
        <p className="mt-1 text-sm text-zinc-700">
          {band === "efficient"
            ? "We didn't find a cheaper rated model or a pricing lever that lowers your bill with the prices we track today."
            : `We found about ${formatUsd(monthly)} a month in savings. That's probably not worth a migration on its own.`}{" "}
          Prices change often. Leave your email and we&apos;ll tell you when prices drop for your stack.
        </p>
        <div className="mt-3">
          <LeadCapture intent="price_drop_alert" actions={actions} emailOnly submitLabel="Tell me when prices drop" />
        </div>
      </section>
    );
  }

  return null;
}
