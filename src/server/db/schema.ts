import { doublePrecision, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Daily LLM usage, one row per UTC day. `spentUsd` holds reserved worst-case cost for calls in
 * flight plus actual cost for finished calls, so the cap holds across server instances.
 */
export const llmDailyUsage = pgTable("llm_daily_usage", {
  day: text("day").primaryKey(), // YYYY-MM-DD (UTC)
  requests: integer("requests").notNull().default(0),
  spentUsd: doublePrecision("spent_usd").notNull().default(0),
});

/**
 * Fixed-window rate-limit counters. `keyHash` is a salted SHA-256 of the client IP: raw IPs are
 * never stored. `scope` lets the lead form reuse the table later.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    scope: text("scope").notNull(),
    keyHash: text("key_hash").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.scope, table.keyHash, table.windowStart] })],
);
