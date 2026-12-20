import "server-only";
import { cacheLife } from "next/cache";
import { ReportIdSchema } from "@/domain";
import { readStorageConfig } from "@/server/config";
import { createDbStores } from "@/server/db/postgres-stores";
import { logServerError } from "@/server/log-error";
import { getPublicReport, type PublicReport } from "@/server/reports/service";

export type LoadedReport =
  | { status: "ok"; report: PublicReport }
  | { status: "not_found" }
  | { status: "unavailable" };

/**
 * The public view of a saved report, shared by the page, its metadata, its Open Graph image and
 * the API. Saved reports never change, so a found report is cached for as long as possible; a
 * miss is cached briefly. Malformed ids never reach the database.
 */
export async function loadPublicReport(id: string): Promise<LoadedReport> {
  "use cache";
  if (!ReportIdSchema.safeParse(id).success) {
    cacheLife("max");
    return { status: "not_found" };
  }
  const storage = readStorageConfig(process.env);
  if (!storage.enabled) {
    cacheLife("seconds");
    return { status: "unavailable" };
  }
  let report;
  try {
    report = await getPublicReport(id, createDbStores(storage.config.DATABASE_URL).reports);
  } catch (error) {
    logServerError("report/load", error);
    throw error;
  }
  if (!report) {
    cacheLife("minutes");
    return { status: "not_found" };
  }
  cacheLife("max");
  return { status: "ok", report };
}
