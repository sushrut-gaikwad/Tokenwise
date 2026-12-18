import { createHash } from "node:crypto";
import {
  INTAKE_FALLBACK_MESSAGES,
  INTAKE_MAX_DESCRIPTION_CHARS,
  IntakeRequestSchema,
  type IntakeFallbackReason,
  type IntakeResponse,
} from "@/domain";
import type { IntakeConfigResult } from "../config";
import type { GuardStore } from "../guard-store";
import { normaliseExtraction } from "./normalise";
import { buildOutputJsonSchema, buildSystemPrompt, buildUserMessage, type PromptModel } from "./prompt";

/**
 * Plain-English intake pipeline, independent of Next.js and of the Groq SDK so every path can be
 * tested. Order: validate input → config → per-IP rate limit → daily request/spend reservation →
 * model call (no retries) → JSON parse → Zod + deterministic checks → settle actual cost.
 * Every failure returns a fallback telling the user to use the manual form.
 */

export interface ModelRequest {
  system: string;
  user: string;
  jsonSchema: Record<string, unknown>;
}

export type ModelCallResult =
  | {
      ok: true;
      content: string | null;
      finishReason: string | null;
      usage: { promptTokens: number; completionTokens: number } | null;
    }
  | { ok: false; error: "timeout" | "provider_rate_limited" | "unavailable" | "invalid_output" };

export type CallModel = (request: ModelRequest) => Promise<ModelCallResult>;

export interface IntakeDeps {
  config: IntakeConfigResult;
  /** null when no database is configured (intake is then disabled). */
  store: GuardStore | null;
  callModel: CallModel | null;
  models: readonly PromptModel[];
  /** List price of the configured model, USD per 1M tokens (from the pricing catalogue). */
  pricing: { inputPerMTok: number; outputPerMTok: number } | null;
  clientIp: string | null;
  now: Date;
}

export interface IntakeResult {
  httpStatus: number;
  body: IntakeResponse;
}

const HTTP_STATUS: Record<IntakeFallbackReason, number> = {
  disabled: 503,
  input_too_long: 413,
  invalid_request: 400,
  rate_limited: 429,
  budget_exhausted: 429,
  provider_rate_limited: 429,
  timeout: 504,
  unavailable: 503,
  invalid_output: 502,
  nothing_extracted: 422,
};

function fallback(reason: IntakeFallbackReason): IntakeResult {
  return {
    httpStatus: HTTP_STATUS[reason],
    body: { status: "fallback", reason, message: INTAKE_FALLBACK_MESSAGES[reason] },
  };
}

export function hashClientKey(ip: string | null, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip ?? "unknown"}`).digest("hex");
}

const utcDay = (now: Date) => now.toISOString().slice(0, 10);
const utcHourStart = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours()));

/**
 * Worst-case cost of one call, reserved before calling. Input tokens are bounded by the prompt's
 * character count (a token is at least one character for this text), output by max tokens.
 */
export function worstCaseCostUsd(
  inputChars: number,
  maxOutputTokens: number,
  pricing: { inputPerMTok: number; outputPerMTok: number },
): number {
  return (inputChars * pricing.inputPerMTok + maxOutputTokens * pricing.outputPerMTok) / 1_000_000;
}

export async function runIntake(body: unknown, deps: IntakeDeps): Promise<IntakeResult> {
  // 1. Input: bounded and well-formed before anything costs money.
  const description = (body as { description?: unknown } | null)?.description;
  if (typeof description === "string" && description.trim().length > INTAKE_MAX_DESCRIPTION_CHARS) {
    return fallback("input_too_long");
  }
  const request = IntakeRequestSchema.safeParse(body);
  if (!request.success) return fallback("invalid_request");

  // 2. Configuration: AI off unless everything needed for safe operation is present.
  if (!deps.config.enabled || !deps.store || !deps.callModel || !deps.pricing) return fallback("disabled");
  const { config } = deps.config;
  const store = deps.store;

  const system = buildSystemPrompt(deps.models);
  const user = buildUserMessage(request.data.description);
  const day = utcDay(deps.now);
  const reserveUsd = worstCaseCostUsd(system.length + user.length, config.LLM_MAX_OUTPUT_TOKENS, deps.pricing);

  // 3–4. Guards. Database errors fail closed: no limit check, no LLM call.
  try {
    const allowed = await store.consumeRateLimit({
      scope: "intake",
      keyHash: hashClientKey(deps.clientIp, config.RATE_LIMIT_SALT),
      windowStart: utcHourStart(deps.now),
      limit: config.INTAKE_RATE_LIMIT_PER_HOUR,
    });
    if (!allowed) return fallback("rate_limited");

    const reservation = await store.reserveBudget({
      day,
      reserveUsd,
      maxRequests: config.LLM_DAILY_REQUEST_LIMIT,
      capUsd: config.LLM_DAILY_SPEND_CAP_USD,
    });
    if (reservation !== "ok") return fallback("budget_exhausted");
  } catch {
    return fallback("unavailable");
  }

  // 5. Model call.
  const result = await deps.callModel({ system, user, jsonSchema: buildOutputJsonSchema(deps.models) });

  // Replace the reservation with the actual cost when usage is known; otherwise keep the
  // worst-case reservation (conservative).
  if (result.ok && result.usage) {
    const actualUsd =
      (result.usage.promptTokens * deps.pricing.inputPerMTok +
        result.usage.completionTokens * deps.pricing.outputPerMTok) /
      1_000_000;
    try {
      await store.settleBudget({ day, reserveUsd, actualUsd });
    } catch {
      // Settlement is best effort; the reservation already counts against the cap.
    }
  }

  if (!result.ok) return fallback(result.error);
  if (result.finishReason !== "stop" || result.content === null) return fallback("invalid_output");

  // 6. Parse and validate.
  let json: unknown;
  try {
    json = JSON.parse(result.content);
  } catch {
    return fallback("invalid_output");
  }
  const normalised = normaliseExtraction(json, { description: request.data.description, models: deps.models });
  if (!normalised.ok) return fallback(normalised.reason);

  return { httpStatus: 200, body: { status: "ok", lines: normalised.lines, notes: normalised.notes } };
}
