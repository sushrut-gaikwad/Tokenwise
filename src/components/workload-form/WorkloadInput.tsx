"use client";

import { useState, useSyncExternalStore } from "react";
import type { Workload } from "@/domain";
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

interface WorkloadInputProps {
  modelOptions: readonly ModelOption[];
}

/**
 * Client entry point for manual workload input. The form reads saved state from localStorage,
 * so it mounts only on the client; the server renders a placeholder of similar height.
 *
 * TODO(engine): replace the confirmation panel with a call into the cost engine.
 */
export function WorkloadInput({ modelOptions }: WorkloadInputProps) {
  const isClient = useIsClient();
  const [submitted, setSubmitted] = useState<Workload | null>(null);

  if (!isClient) {
    return (
      <div aria-busy="true" className="h-96 animate-pulse rounded-lg bg-zinc-100">
        <span className="sr-only">Loading the workload form…</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <WorkloadForm modelOptions={modelOptions} onValidSubmit={setSubmitted} />
      <div aria-live="polite">
        {submitted ? (
          <section
            aria-labelledby="workload-validated-title"
            className="rounded-lg border border-teal-700 bg-teal-50 p-4 text-sm text-teal-950"
          >
            <h2 id="workload-validated-title" className="font-semibold">
              Workload validated ({submitted.lines.length}{" "}
              {submitted.lines.length === 1 ? "line" : "lines"})
            </h2>
            <p className="mt-1">
              Cost calculation isn&apos;t connected yet. This is the data the cost engine will
              receive.
            </p>
            <details className="mt-2">
              <summary className="cursor-pointer font-medium underline">Show validated data</summary>
              <pre className="mt-2 max-h-80 overflow-auto rounded bg-white p-3 text-xs text-zinc-900">
                {JSON.stringify(submitted, null, 2)}
              </pre>
            </details>
          </section>
        ) : null}
      </div>
    </div>
  );
}
