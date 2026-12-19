import { createHash } from "node:crypto";
import type { GuardStore } from "./guard-store";

/**
 * Rate limiting shared by every public write endpoint, stored in the `rate_limits` table. Each
 * scope is counted separately:
 * - intake, report, lead: per client IP, per UTC hour (defaults live in config.ts);
 * - email_daily: one global counter per UTC day (key "global");
 * - email_recipient: per recipient address (hashed), per UTC day.
 */
export const RATE_LIMIT_SCOPES = ["intake", "lead", "report", "email_daily", "email_recipient"] as const;
export type RateLimitScope = (typeof RATE_LIMIT_SCOPES)[number];

/** Salted SHA-256 of the client IP. Raw IPs are never stored or logged. */
export function hashClientKey(ip: string | null, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip ?? "unknown"}`).digest("hex");
}

/** Salted SHA-256 of an email address, for the per-recipient limit (the limit table never holds emails). */
export function hashEmailKey(email: string, salt: string): string {
  return createHash("sha256").update(`${salt}:email:${email.trim().toLowerCase()}`).digest("hex");
}

export function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function utcHourStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours()));
}

/** Counts one request in the current UTC hour; false when the client is over its limit. */
export function consumeClientRateLimit(
  store: GuardStore,
  input: { scope: "intake" | "lead" | "report"; clientIp: string | null; salt: string; limit: number; now: Date },
): Promise<boolean> {
  return store.consumeRateLimit({
    scope: input.scope,
    keyHash: hashClientKey(input.clientIp, input.salt),
    windowStart: utcHourStart(input.now),
    limit: input.limit,
  });
}
