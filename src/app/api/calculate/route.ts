import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import {
  PRODUCTION_CATALOG,
  PRODUCTION_PRICING_SOURCES,
  PRODUCTION_QUALITY_TIERS,
  PRODUCTION_RATING_SOURCES,
} from "@/engine/production-inputs";
import { buildReport } from "@/server/report/build-report";

/** A full 20-line workload is a few KB; anything far larger is rejected before parsing. */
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

/** Runs the deterministic cost engine for a validated workload. */
export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY_BYTES) {
    return json({ status: "error", message: "That workload is too large." }, 413);
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return json({ status: "error", message: "That workload is too large." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ status: "error", message: "We couldn't read that request." }, 400);
  }
  const result = buildReport(body, INPUTS);
  if (!result.ok) return json({ status: "error", message: result.message }, result.status);
  return json({ status: "ok", ...result.payload }, 200);
}
