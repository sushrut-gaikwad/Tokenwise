"use client";

import { LeadCapture } from "./LeadCapture";
import { useReportInteraction } from "./ReportInteraction";

/** "Email me this report", or the consultation form once the Meterline button is pressed. */
export function LeadSection() {
  const { actions, leadIntent, emailRef, leadSectionRef } = useReportInteraction();
  const consultation = leadIntent === "consultation";
  return (
    <section ref={leadSectionRef} aria-labelledby="lead-heading" className="rounded-lg border border-zinc-200 bg-white p-4 sm:p-6">
      <h3 id="lead-heading" className="text-base font-semibold text-zinc-900">
        {consultation ? "Talk to Meterline about these savings" : "Email me this report"}
      </h3>
      <p className="mt-1 text-sm text-zinc-700">
        {consultation
          ? "Leave your details and Meterline will get in touch to arrange a call."
          : "Get a link to this report in your inbox."}
      </p>
      <div className="mt-3">
        <LeadCapture
          ref={emailRef}
          intent={leadIntent}
          actions={actions}
          submitLabel={consultation ? "Request a call" : "Email me the report"}
        />
      </div>
    </section>
  );
}
