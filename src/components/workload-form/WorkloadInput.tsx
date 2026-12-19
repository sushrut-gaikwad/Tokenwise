"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import type { Workload } from "@/domain";
import type { ReportPayload } from "@/engine";
import { createReportActions } from "../results/report-actions";
import { ResultsView } from "../results/ResultsView";
import type { ModelOption } from "./model-options";
import { WorkloadForm } from "./WorkloadForm";

const noopSubscribe = () => () => {};

/** `false` during SSR and hydration, `true` afterwards — without a setState-in-effect. */
function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/**
 * Shape check on our own endpoint's response before rendering it. The engine output is typed
 * on the server; this guards against an error page or a truncated body.
 */
const ReportResponseSchema = z.looseObject({
  status: z.literal("ok"),
  report: z.looseObject({
    lines: z.array(z.looseObject({ lineId: z.string() })).min(1),
    totals: z.looseObject({ baselineMonthlyUsd: z.number().finite() }),
  }),
  sources: z.looseObject({ pricing: z.array(z.unknown()), ratings: z.array(z.unknown()) }),
});

type ReportState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ready"; payload: ReportPayload; workload: Workload }
  | { kind: "error"; message: string };

const REPORT_TIMEOUT_MS = 20_000;

async function requestReport(workload: Workload): Promise<ReportState> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPORT_TIMEOUT_MS);
  try {
    const response = await fetch("/api/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(workload),
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);
    const parsed = ReportResponseSchema.safeParse(body);
    if (parsed.success) {
      const { report, sources } = parsed.data as unknown as ReportPayload;
      return { kind: "ready", payload: { report, sources }, workload };
    }
    const message = (body as { message?: unknown } | null)?.message;
    return { kind: "error", message: typeof message === "string" ? message : "We couldn't calculate your results. Please try again." };
  } catch {
    return { kind: "error", message: "We couldn't reach the calculator. Check your connection and try again." };
  } finally {
    clearTimeout(timer);
  }
}

interface WorkloadInputProps {
  modelOptions: readonly ModelOption[];
}

/**
 * Client entry point: workload form, then results from the deterministic engine
 * (POST /api/calculate). The form reads saved state from localStorage, so it mounts only on the
 * client; the server renders a placeholder of similar height.
 */
export function WorkloadInput({ modelOptions }: WorkloadInputProps) {
  const isClient = useIsClient();
  const [state, setState] = useState<ReportState>({ kind: "idle" });
  // One set of actions per calculation, so sharing then emailing saves a single report.
  const actions = useMemo(() => (state.kind === "ready" ? createReportActions({ workload: state.workload }) : null), [state]);

  if (!isClient) {
    return (
      <div aria-busy="true" className="h-96 animate-pulse rounded-lg bg-zinc-100">
        <span className="sr-only">Loading the workload form…</span>
      </div>
    );
  }

  const calculate = async (workload: Workload) => {
    setState({ kind: "loading" });
    setState(await requestReport(workload));
  };

  return (
    <div className="space-y-10">
      <WorkloadForm modelOptions={modelOptions} onValidSubmit={calculate} />
      <div aria-live="polite" aria-busy={state.kind === "loading"}>
        {state.kind === "loading" ? <p className="text-sm text-zinc-700">Calculating your results…</p> : null}
        {state.kind === "error" ? (
          <p role="alert" className="rounded-md border border-red-700 bg-red-50 p-3 text-sm text-red-800">{state.message}</p>
        ) : null}
      </div>
      {state.kind === "ready" && actions ? <ResultsView payload={state.payload} actions={actions} /> : null}
    </div>
  );
}
