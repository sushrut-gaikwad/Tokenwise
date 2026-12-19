import { sql, type SQL } from "drizzle-orm";
import type { GuardStore } from "../guard-store";
import { llmDailyUsage, rateLimits } from "./schema";

/** Runs one SQL statement and returns its rows. Supabase Postgres in production, PGlite in tests. */
export type ExecuteSql = (query: SQL) => Promise<{ rows: unknown[] }>;

/**
 * Postgres implementation of the guards. Every check-and-increment is a single
 * INSERT … ON CONFLICT DO UPDATE … WHERE … RETURNING statement. Postgres locks the conflicting
 * row for the update and re-checks the WHERE clause against its latest version, so concurrent
 * requests on any number of server instances can't push a counter past its limit: no row
 * returned means the request was refused.
 */
export function createSqlGuardStore(execute: ExecuteSql): GuardStore {
  return {
    async consumeRateLimit({ scope, keyHash, windowStart, limit }) {
      if (limit < 1) return false;
      const result = await execute(sql`
        INSERT INTO ${rateLimits} (scope, key_hash, window_start, count)
        VALUES (${scope}, ${keyHash}, ${windowStart.toISOString()}, 1)
        ON CONFLICT (scope, key_hash, window_start)
        DO UPDATE SET count = ${rateLimits}.count + 1
        WHERE ${rateLimits}.count < ${limit}
        RETURNING count`);
      return result.rows.length > 0;
    },

    async reserveBudget({ day, reserveUsd, maxRequests, capUsd }) {
      if (maxRequests < 1) return "request_limit";
      if (!(reserveUsd >= 0) || reserveUsd > capUsd) return "spend_cap";
      const result = await execute(sql`
        INSERT INTO ${llmDailyUsage} (day, requests, spent_usd)
        VALUES (${day}, 1, ${reserveUsd})
        ON CONFLICT (day)
        DO UPDATE SET
          requests = ${llmDailyUsage}.requests + 1,
          spent_usd = ${llmDailyUsage}.spent_usd + ${reserveUsd}
        WHERE ${llmDailyUsage}.requests < ${maxRequests}
          AND ${llmDailyUsage}.spent_usd + ${reserveUsd} <= ${capUsd}
        RETURNING requests`);
      if (result.rows.length > 0) return "ok";

      // Refused: read the row only to choose the message (the refusal itself was atomic).
      const current = await execute(sql`SELECT requests FROM ${llmDailyUsage} WHERE day = ${day}`);
      const requests = Number((current.rows[0] as { requests?: unknown } | undefined)?.requests ?? 0);
      return requests >= maxRequests ? "request_limit" : "spend_cap";
    },

    async settleBudget({ day, reserveUsd, actualUsd }) {
      // Records the actual cost, even if it is larger than the reservation (it never should be;
      // if it is, the cost bound is wrong and later reservations see the true spend).
      await execute(sql`
        UPDATE ${llmDailyUsage}
        SET spent_usd = GREATEST(0, spent_usd - ${reserveUsd} + ${actualUsd})
        WHERE day = ${day}`);
    },
  };
}
