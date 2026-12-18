import { WorkloadSchema } from "@/domain";
import {
  collectReportSources,
  EngineInputError,
  optimiseWorkload,
  type EngineCatalog,
  type QualityTierTable,
  type ReportPayload,
  type SourceInfo,
} from "@/engine";

export type BuildReportResult =
  | { ok: true; payload: ReportPayload }
  | { ok: false; status: 400; message: string };

export interface ReportInputs {
  catalog: EngineCatalog;
  tiers: QualityTierTable;
  pricingSources: Readonly<Record<string, SourceInfo>>;
  ratingSources: Readonly<Record<string, SourceInfo>>;
}

/** Validates an untrusted workload and runs the deterministic engine on it. No LLM involved. */
export function buildReport(body: unknown, inputs: ReportInputs): BuildReportResult {
  const workload = WorkloadSchema.safeParse(body);
  if (!workload.success) {
    return { ok: false, status: 400, message: "The workload is invalid. Please check the form and try again." };
  }
  try {
    const report = optimiseWorkload(workload.data, inputs.catalog, inputs.tiers);
    const sources = collectReportSources(report, inputs.catalog, inputs.tiers, inputs.pricingSources, inputs.ratingSources);
    return { ok: true, payload: { report, sources } };
  } catch (error) {
    if (error instanceof EngineInputError) {
      return { ok: false, status: 400, message: "One of the selected models isn't in our catalogue. Please choose it again." };
    }
    throw error;
  }
}
