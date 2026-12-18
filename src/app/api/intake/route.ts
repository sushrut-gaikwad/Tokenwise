import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { PRODUCTION_CATALOG } from "@/engine/production-inputs";
import { readIntakeConfig } from "@/server/config";
import { createNeonGuardStore } from "@/server/db/neon-guard-store";
import { createGroqCaller } from "@/server/intake/groq-model";
import { runIntake } from "@/server/intake/service";

/** Generous upper bound on the raw request body; the description itself is capped separately. */
const MAX_BODY_BYTES = 16 * 1024;

const models = PRODUCTION_CATALOG.models.map(({ providerId, modelId, displayName }) => ({
  providerId,
  modelId,
  displayName,
}));

/** On Vercel the first x-forwarded-for entry is the client address set by the platform. */
function clientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || null;
}

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  let body: unknown = null;
  if (declaredLength <= MAX_BODY_BYTES) {
    const text = await request.text();
    if (text.length <= MAX_BODY_BYTES) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    } else {
      body = { description: "x".repeat(MAX_BODY_BYTES) }; // reported as too long
    }
  } else {
    body = { description: "x".repeat(MAX_BODY_BYTES) };
  }

  const config = readIntakeConfig(process.env);
  // Sourced list price of the configured model; without one the spend cap can't be enforced.
  const priced = config.enabled
    ? PRODUCTION_CATALOG.models.find((m) => m.providerId === "groq" && m.modelId === config.config.GROQ_MODEL)
    : undefined;

  const result = await runIntake(body, {
    config,
    store: config.enabled ? createNeonGuardStore(config.config.DATABASE_URL) : null,
    callModel: config.enabled ? createGroqCaller(config.config) : null,
    models,
    pricing: priced
      ? { inputPerMTok: priced.standard.input.usdPerMTok, outputPerMTok: priced.standard.output.usdPerMTok }
      : null,
    clientIp: clientIp(request),
    now: new Date(),
  });
  return json(result.body, result.httpStatus);
}
