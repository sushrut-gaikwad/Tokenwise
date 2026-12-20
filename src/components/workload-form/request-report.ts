import { z } from "zod";
import type { Workload } from "@/domain";
import type { ReportPayload } from "@/engine";

/**
 * Calls POST /api/calculate. Loaded on the first calculation (dynamic import), so Zod isn't part
 * of the JavaScript the page needs to become interactive.
 */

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

export type ReportState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ready"; payload: ReportPayload; workload: Workload; calculation: number }
  | { kind: "error"; message: string };

const REPORT_TIMEOUT_MS = 20_000;

export async function requestReport(workload: Workload): Promise<ReportState> {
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
      return { kind: "ready", payload: { report, sources }, workload, calculation: Date.now() };
    }
    const message = (body as { message?: unknown } | null)?.message;
    return { kind: "error", message: typeof message === "string" ? message : "We couldn't calculate your results. Please try again." };
  } catch {
    return { kind: "error", message: "We couldn't reach the calculator. Check your connection and try again." };
  } finally {
    clearTimeout(timer);
  }
}
