/**
 * Storage operations behind the intake's abuse protection. Each method is a single atomic
 * statement in Postgres (see neon-guard-store.ts), so concurrent requests on different server
 * instances can never exceed a limit. Tests use an in-memory implementation.
 */
export interface GuardStore {
  /** Counts one request for this key in this window; false if the limit is already reached. */
  consumeRateLimit(input: {
    scope: string;
    keyHash: string;
    windowStart: Date;
    limit: number;
  }): Promise<boolean>;

  /**
   * Reserves one request and `reserveUsd` of worst-case cost for `day`.
   * Returns "ok", or why it was refused.
   */
  reserveBudget(input: {
    day: string;
    reserveUsd: number;
    maxRequests: number;
    capUsd: number;
  }): Promise<"ok" | "request_limit" | "spend_cap">;

  /** Replaces a reservation with the actual cost once it is known. */
  settleBudget(input: { day: string; reserveUsd: number; actualUsd: number }): Promise<void>;
}
