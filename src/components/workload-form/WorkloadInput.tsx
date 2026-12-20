"use client";

import { useDeferredValue, useRef, useState, useSyncExternalStore } from "react";
import type { Workload } from "@/domain";
import dynamic from "next/dynamic";
import type { ModelOption } from "./model-options";
import { IntakePanel } from "./IntakePanel";
import type { ReportState } from "./request-report";
import type { WorkloadFormHandle } from "./WorkloadForm";

/**
 * The results dashboard (and its lead and share forms) loads only after the first calculation,
 * so it isn't part of the JavaScript the page needs to become interactive.
 */
const ResultsView = dynamic(() => import("../results/ResultsView").then((m) => m.ResultsView), {
  loading: () => <p className="text-sm text-zinc-700">Loading your results…</p>,
});

/**
 * The form (with Zod and React Hook Form) is its own chunk, loaded after hydration, so its code
 * runs in a separate task from the page's first JavaScript.
 */
const WorkloadForm = dynamic(() => import("./WorkloadForm").then((m) => m.WorkloadForm), {
  ssr: false,
  loading: () => (
    <div aria-busy="true" className="h-96 animate-pulse rounded-xl bg-zinc-200/60">
      <span className="sr-only">Loading the workload form…</span>
    </div>
  ),
});

const noopSubscribe = () => () => {};

/** `false` during SSR and hydration, `true` afterwards — without a setState-in-effect. */
function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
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
  // The form reads localStorage, so it mounts only on the client. It mounts at transition
  // priority: React renders it in small slices that yield to the browser instead of one long task
  // that blocks input (Lighthouse's TBT). The plain-English panel needs no stored state, so it is
  // server-rendered and visible straight away.
  const isClient = useDeferredValue(useIsClient(), false);
  const [state, setState] = useState<ReportState>({ kind: "idle" });
  const formRef = useRef<WorkloadFormHandle>(null);

  const calculate = async (workload: Workload) => {
    setState({ kind: "loading" });
    const { requestReport } = await import("./request-report");
    setState(await requestReport(workload));
  };

  return (
    <div className="space-y-12">
      <div className="space-y-12">
        <div id="describe" className="scroll-mt-20">
          <IntakePanel onExtracted={(lines) => formRef.current?.loadExtractedLines(lines) ?? false} />
        </div>
        <div id="workloads" className="scroll-mt-20">
        {isClient ? (
          <WorkloadForm ref={formRef} modelOptions={modelOptions} onValidSubmit={calculate} />
        ) : (
          <div aria-busy="true" className="h-96 animate-pulse rounded-xl bg-zinc-200/60">
            <span className="sr-only">Loading the workload form…</span>
          </div>
        )}
        </div>
      </div>
      <div aria-live="polite" aria-busy={state.kind === "loading"}>
        {state.kind === "loading" ? <p className="text-sm text-zinc-700">Calculating your results…</p> : null}
        {state.kind === "error" ? (
          <p role="alert" className="rounded-md border border-red-700 bg-red-50 p-3 text-sm text-red-800">{state.message}</p>
        ) : null}
      </div>
      {state.kind === "ready" ? <ResultsView key={state.calculation} step={3} payload={state.payload} source={{ workload: state.workload }} /> : null}
    </div>
  );
}
