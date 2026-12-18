import "server-only";
import { neon } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import type { GuardStore } from "../guard-store";
import { llmDailyUsage, rateLimits } from "./schema";

/**
 * Postgres (Neon) implementation of the intake guards. Every check-and-increment is a single
 * INSERT … ON CONFLICT DO UPDATE … WHERE … RETURNING statement, so it is atomic across
 * concurrent requests and server instances: no row returned means the limit was reached.
 */
export function createNeonGuardStore(databaseUrl: string): GuardStore {
  const db = drizzle({ client: neon(databaseUrl) });

  return {
    async consumeRateLimit({ scope, keyHash, windowStart, limit }) {
      const result = await db.execute(sql`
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
      if (reserveUsd > capUsd) return "spend_cap";
      const result = await db.execute(sql`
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

      // Refused: read the row only to pick the right message (the refusal itself was atomic).
      const current = await db.execute(sql`
        SELECT requests FROM ${llmDailyUsage} WHERE day = ${day}`);
      const requests = Number((current.rows[0] as { requests?: unknown } | undefined)?.requests ?? 0);
      return requests >= maxRequests ? "request_limit" : "spend_cap";
    },

    async settleBudget({ day, reserveUsd, actualUsd }) {
      await db.execute(sql`
        UPDATE ${llmDailyUsage}
        SET spent_usd = GREATEST(0, spent_usd - ${reserveUsd} + ${actualUsd})
        WHERE day = ${day}`);
    },
  };
}
