import { randomBytes } from "node:crypto";
import { z } from "zod";
import { ReportIdSchema, reportPath, WorkloadSchema, type CreateReportResponse, type Workload } from "@/domain";
import type { ReportPayload } from "@/engine";
import type { StorageConfigResult } from "../config";
import type { GuardStore } from "../guard-store";
import { buildReport, type ReportInputs } from "../report/build-report";
import { consumeClientRateLimit } from "../request-guard";
import type { ReportStore } from "./report-store";

/**
 * Saved, shareable reports. The server never trusts results sent by a client: it validates the
 * workload, strips anything free-text, recomputes the report with the deterministic engine and
 * stores that. Public reads return only the fields listed in PublicReport.
 */

export const REPORT_SCHEMA_VERSION = 1;

/** 128 random bits, base64url: 22 characters, matching ReportIdSchema. */
export function newRandomId(): string {
  return randomBytes(16).toString("base64url");
}

/**
 * Drops what a visitor typed freely. Labels ("Acme support bot") can name a company or person,
 * and client line ids are arbitrary strings, so both are replaced before the workload is stored
 * or shown on a public page. Every numeric and categorical field is kept as validated.
 */
export function sanitiseWorkload(workload: Workload): Workload {
  return {
    lines: workload.lines.map((line, index) => ({
      id: `line-${index + 1}`,
      providerId: line.providerId,
      modelId: line.modelId,
      requestsPerMonth: line.requestsPerMonth,
      avgInputTokens: line.avgInputTokens,
      avgOutputTokens: line.avgOutputTokens,
      taskType: line.taskType,
      qualityRequirement: line.qualityRequirement,
      cacheablePrefixShare: line.cacheablePrefixShare,
      batchableShare: line.batchableShare,
    })),
  };
}

export interface CreateReportDeps {
  storage: StorageConfigResult;
  /** null when no database is configured. */
  reports: ReportStore | null;
  guard: GuardStore | null;
  inputs: ReportInputs;
  clientIp: string | null;
  now: Date;
  newId?: () => string;
}

export interface ServiceResult<T> {
  httpStatus: number;
  body: T;
}

const error = (httpStatus: number, message: string): ServiceResult<CreateReportResponse> => ({
  httpStatus,
  body: { status: "error", message },
});

export async function createReport(body: unknown, deps: CreateReportDeps): Promise<ServiceResult<CreateReportResponse>> {
  const parsed = WorkloadSchema.safeParse(body);
  if (!parsed.success) return error(400, "The workload is invalid. Please check the form and try again.");

  if (!deps.storage.enabled || !deps.reports || !deps.guard) {
    return error(503, "Saving reports isn't available right now. Your results above are unaffected.");
  }

  const allowed = await consumeClientRateLimit(deps.guard, {
    scope: "report",
    clientIp: deps.clientIp,
    salt: deps.storage.config.RATE_LIMIT_SALT,
    limit: deps.storage.config.REPORT_RATE_LIMIT_PER_HOUR,
    now: deps.now,
  });
  if (!allowed) return error(429, "You've saved a lot of reports in the last hour. Please try again later.");

  const workload = sanitiseWorkload(parsed.data);
  const built = buildReport(workload, deps.inputs);
  if (!built.ok) return error(built.status, built.message);

  const id = (deps.newId ?? newRandomId)();
  await deps.reports.insertReport({
    id,
    schemaVersion: REPORT_SCHEMA_VERSION,
    workload,
    result: built.payload,
    pricingCatalogVersion: deps.inputs.catalog.version,
    createdAt: deps.now,
  });
  return { httpStatus: 201, body: { status: "ok", id, path: reportPath(id) } };
}

// --- Reading -------------------------------------------------------------------------------------

/**
 * Light shape check on the stored engine output (our own data, written by createReport). The full
 * types are the engine's TypeScript interfaces; this guards against a damaged or foreign row.
 */
const StoredResultSchema = z.looseObject({
  report: z.looseObject({
    lines: z.array(z.looseObject({ lineId: z.string() })).min(1),
    totals: z.looseObject({ baselineMonthlyUsd: z.number().finite() }),
  }),
  sources: z.looseObject({ pricing: z.array(z.unknown()), ratings: z.array(z.unknown()) }),
});

const StoredReportRowSchema = z.object({
  id: ReportIdSchema,
  schema_version: z.literal(REPORT_SCHEMA_VERSION),
  workload: WorkloadSchema,
  result: StoredResultSchema,
  pricing_catalog_version: z.string().min(1),
  created_at: z.coerce.date(),
});

/** Everything a public report exposes. Nothing else from the row (or from leads) is returned. */
export interface PublicReport {
  id: string;
  createdAt: string;
  pricingCatalogVersion: string;
  workload: Workload;
  report: ReportPayload["report"];
  sources: ReportPayload["sources"];
}

/** The public view of a saved report, or null if the id is malformed, unknown or unreadable. */
export async function getPublicReport(id: string, store: ReportStore): Promise<PublicReport | null> {
  if (!ReportIdSchema.safeParse(id).success) return null;
  const row = await store.findReport(id);
  if (!row) return null;
  const parsed = StoredReportRowSchema.safeParse(row);
  if (!parsed.success) return null;
  const { report, sources } = parsed.data.result as unknown as ReportPayload;
  // Defence in depth: rows written by createReport never contain labels, but a row written any
  // other way might. Free text is removed again before anything is made public.
  const lines = report.lines.map((line) => {
    const { label: _label, ...rest } = line;
    void _label;
    return rest;
  });
  return {
    id: parsed.data.id,
    createdAt: parsed.data.created_at.toISOString(),
    pricingCatalogVersion: parsed.data.pricing_catalog_version,
    workload: sanitiseWorkload(parsed.data.workload),
    report: { ...report, lines },
    sources,
  };
}
