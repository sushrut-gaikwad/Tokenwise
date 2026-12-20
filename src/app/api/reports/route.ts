import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import {
  PRODUCTION_CATALOG,
  PRODUCTION_PRICING_SOURCES,
  PRODUCTION_QUALITY_TIERS,
  PRODUCTION_RATING_SOURCES,
} from "@/engine/production-inputs";
import { readJsonBody } from "@/app/_reports/request-body";
import { resolveClientIp } from "@/server/client-ip";
import { logServerError } from "@/server/log-error";
import { readStorageConfig } from "@/server/config";
import { createDbStores } from "@/server/db/postgres-stores";
import { createReport } from "@/server/reports/service";

/** A full 20-line workload is a few KB. */
const MAX_BODY_BYTES = 64 * 1024;

const INPUTS = {
  catalog: PRODUCTION_CATALOG,
  tiers: PRODUCTION_QUALITY_TIERS,
  pricingSources: PRODUCTION_PRICING_SOURCES,
  ratingSources: PRODUCTION_RATING_SOURCES,
};

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Saves a report. Takes only a workload: the results are recomputed here with the deterministic
 * engine, so a client can't store numbers it made up.
 */
export async function POST(request: NextRequest) {
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body === "too_large") return json({ status: "error", message: "That workload is too large." }, 413);
  if (body === "invalid") return json({ status: "error", message: "We couldn't read that request." }, 400);

  const storage = readStorageConfig(process.env);
  const stores = storage.enabled ? createDbStores(storage.config.DATABASE_URL) : null;
  let result;
  try {
    result = await createReport(body, {
      storage,
      reports: stores?.reports ?? null,
      guard: stores?.guard ?? null,
      inputs: INPUTS,
      clientIp: resolveClientIp(request.headers, process.env),
      now: new Date(),
    });
  } catch (error) {
    logServerError("api/reports", error);
    // Database or provider error. Don't claim anything was or wasn't saved: we can't be sure.
    return json({ status: "error", message: "Something went wrong on our side. Please try again in a moment." }, 500);
  }
  return json(result.body, result.httpStatus);
}
