import { createHash } from "node:crypto";
import type { GuardStore } from "./guard-store";

/**
 * Per-client rate limiting shared by every public write endpoint. Each endpoint has its own
 * scope, so limits are counted separately. The lead form will call this with scope "lead".
 */
export const RATE_LIMIT_SCOPES = ["intake", "lead"] as const;
export type RateLimitScope = (typeof RATE_LIMIT_SCOPES)[number];

/** Defaults; each endpoint may override from configuration. */
export const DEFAULT_RATE_LIMIT_PER_HOUR: Readonly<Record<RateLimitScope, number>> = {
  intake: 10,
  lead: 5,
};

/** Salted SHA-256 of the client IP. Raw IPs are never stored or logged. */
export function hashClientKey(ip: string | null, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip ?? "unknown"}`).digest("hex");
}

export function utcHourStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours()));
}

/** Counts one request in the current UTC hour; false when the client is over its limit. */
export function consumeClientRateLimit(
  store: GuardStore,
  input: { scope: RateLimitScope; clientIp: string | null; salt: string; limit: number; now: Date },
): Promise<boolean> {
  return store.consumeRateLimit({
    scope: input.scope,
    keyHash: hashClientKey(input.clientIp, input.salt),
    windowStart: utcHourStart(input.now),
    limit: input.limit,
  });
}
