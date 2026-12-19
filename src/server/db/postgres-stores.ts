import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { GuardStore } from "../guard-store";
import { createSqlLeadStore, type LeadStore } from "../leads/lead-store";
import { createSqlReportStore, type ReportStore } from "../reports/report-store";
import { createSqlGuardStore, type ExecuteSql } from "./sql-guard-store";

/**
 * Postgres over TCP with postgres.js. Works with any Postgres; in production that's Supabase.
 *
 * On Vercel, point DATABASE_URL at Supabase's transaction pooler (port 6543). The pooler hands
 * each statement to any backend connection, so prepared statements are switched off.
 *
 * One small pool per server instance, reused across requests while the instance stays warm.
 * Every statement we run is a single atomic statement, so no transaction has to span requests.
 */
const pools = new Map<string, ExecuteSql>();

function executorFor(databaseUrl: string): ExecuteSql {
  const existing = pools.get(databaseUrl);
  if (existing) return existing;
  const client = postgres(databaseUrl, {
    prepare: false,
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  const db = drizzle({ client });
  const execute: ExecuteSql = async (query) => ({ rows: [...(await db.execute(query))] });
  pools.set(databaseUrl, execute);
  return execute;
}

/** Guards (rate limits, daily LLM budget). */
export function createGuardStore(databaseUrl: string): GuardStore {
  return createSqlGuardStore(executorFor(databaseUrl));
}

/** Guards, saved reports and leads, all on the same database. */
export function createDbStores(databaseUrl: string): { guard: GuardStore; reports: ReportStore; leads: LeadStore } {
  const execute = executorFor(databaseUrl);
  return {
    guard: createSqlGuardStore(execute),
    reports: createSqlReportStore(execute),
    leads: createSqlLeadStore(execute),
  };
}
