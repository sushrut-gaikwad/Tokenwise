import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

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

/**
 * Saved reports, readable by anyone holding the link. Holds no personal data: the workload is
 * stored after sanitising (free-text labels and client line ids are replaced), and the results
 * were computed on the server from it. Lead details live in `leads`, never here.
 */
export const reports = pgTable("reports", {
  /** 128-bit random id, base64url (22 characters). Unguessable; doubles as the share token. */
  id: text("id").primaryKey(),
  /** Version of the stored shape, so old rows can be read after the format changes. */
  schemaVersion: integer("schema_version").notNull(),
  workload: jsonb("workload").notNull(),
  /** The engine's report and its source list, exactly as computed when the report was saved. */
  result: jsonb("result").notNull(),
  pricingCatalogVersion: text("pricing_catalog_version").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Private lead details. Never returned by any public endpoint. One row per (report, email,
 * intent): a repeat submission updates the row instead of adding one.
 */
export const leads = pgTable(
  "leads",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id")
      .notNull()
      // No cascade: leads must survive even if a report row is removed by hand.
      .references(() => reports.id, { onDelete: "restrict" }),
    /** Trimmed and lower-cased. */
    email: text("email").notNull(),
    company: text("company"),
    role: text("role"),
    spendBand: text("spend_band"),
    intent: text("intent").notNull(),
    submissions: integer("submissions").notNull().default(1),
    /** pending | sending | sent | failed | not_configured | limit_reached. "sent" = accepted by the provider. */
    emailStatus: text("email_status").notNull().default("pending"),
    emailAttempts: integer("email_attempts").notNull().default(0),
    emailLastAttemptAt: timestamp("email_last_attempt_at", { withTimezone: true }),
    /** Provider message id once accepted. */
    emailMessageId: text("email_message_id"),
    /** Short error code from the provider (never the full response). */
    emailError: text("email_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("leads_report_email_intent_unique").on(table.reportId, table.email, table.intent),
    index("leads_email_idx").on(table.email),
  ],
);
