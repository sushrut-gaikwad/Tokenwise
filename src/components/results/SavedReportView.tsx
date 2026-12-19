"use client";

import { useMemo } from "react";
import type { ReportPayload } from "@/engine";
import { createReportActions } from "./report-actions";
import { ResultsView } from "./ResultsView";

/** A saved report on its public page. Emailing or sharing it reuses the saved id. */
export function SavedReportView({ reportId, payload, description }: { reportId: string; payload: ReportPayload; description: string }) {
  const actions = useMemo(() => createReportActions({ reportId }), [reportId]);
  return <ResultsView payload={payload} actions={actions} heading="Saved LLM cost report" description={description} focusOnMount={false} />;
}
