"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { LeadIntent, Workload } from "@/domain";
import { createReportActions, type ReportActions } from "./report-actions";

/**
 * Client state shared by the interactive parts of a results page (savings callout, lead form,
 * share panel). The rest of the dashboard can stay server-rendered: it is passed in as children.
 *
 * Only serialisable, public data crosses into the client: a saved report id or the workload the
 * visitor typed on this page (never anything from the leads table).
 */
export type ReportSource = { reportId: string } | { workload: Workload };

interface ReportInteractionValue {
  actions: ReportActions;
  leadIntent: LeadIntent;
  requestConsultation: () => void;
  emailRef: RefObject<HTMLInputElement | null>;
  leadSectionRef: RefObject<HTMLElement | null>;
}

const ReportInteractionContext = createContext<ReportInteractionValue | null>(null);

export function ReportInteractionProvider({ source, children }: { source: ReportSource; children: ReactNode }) {
  const reportId = "reportId" in source ? source.reportId : null;
  const workload = "workload" in source ? source.workload : null;
  // One set of actions per report, so sharing then emailing saves a single report.
  const actions = useMemo(
    () => createReportActions(reportId !== null ? { reportId } : { workload: workload as Workload }),
    [reportId, workload],
  );
  const [leadIntent, setLeadIntent] = useState<LeadIntent>("save_report");
  const emailRef = useRef<HTMLInputElement>(null);
  const leadSectionRef = useRef<HTMLElement>(null);

  const requestConsultation = useCallback(() => {
    setLeadIntent("consultation");
    leadSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    requestAnimationFrame(() => emailRef.current?.focus({ preventScroll: true }));
  }, []);

  const value = useMemo(
    () => ({ actions, leadIntent, requestConsultation, emailRef, leadSectionRef }),
    [actions, leadIntent, requestConsultation],
  );
  return <ReportInteractionContext.Provider value={value}>{children}</ReportInteractionContext.Provider>;
}

export function useReportInteraction(): ReportInteractionValue {
  const value = useContext(ReportInteractionContext);
  if (!value) throw new Error("useReportInteraction must be used inside ReportInteractionProvider");
  return value;
}
