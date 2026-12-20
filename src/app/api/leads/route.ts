import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { readJsonBody } from "@/app/_reports/request-body";
import { resolveClientIp } from "@/server/client-ip";
import { logServerError } from "@/server/log-error";
import { readEmailConfig, readStorageConfig } from "@/server/config";
import { createDbStores } from "@/server/db/postgres-stores";
import { createResendSender } from "@/server/email/resend-sender";
import { submitLead } from "@/server/leads/service";

/** Email, company, role, band and report id: well under 2 KB. */
const MAX_BODY_BYTES = 4 * 1024;

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Stores a lead for a saved report, then tries to email the report link. */
export async function POST(request: NextRequest) {
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body === "too_large") return json({ status: "error", message: "That request is too large." }, 413);
  if (body === "invalid") return json({ status: "error", message: "We couldn't read that request." }, 400);

  const storage = readStorageConfig(process.env);
  const email = readEmailConfig(process.env);
  const stores = storage.enabled ? createDbStores(storage.config.DATABASE_URL) : null;
  let result;
  try {
    result = await submitLead(body, {
      storage,
      email,
      reports: stores?.reports ?? null,
      leads: stores?.leads ?? null,
      guard: stores?.guard ?? null,
      sendEmail: email.enabled ? createResendSender(email.config) : null,
      clientIp: resolveClientIp(request.headers, process.env),
      now: new Date(),
    });
  } catch (error) {
    logServerError("api/leads", error);
    // Database or provider error. Don't claim anything was or wasn't saved: we can't be sure.
    return json({ status: "error", message: "Something went wrong on our side. Please try again in a moment." }, 500);
  }
  return json(result.body, result.httpStatus);
}
