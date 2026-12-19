import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { GuardStore } from "../guard-store";
import { createSqlLeadStore, type LeadStore } from "../leads/lead-store";
import { createSqlReportStore, type ReportStore } from "../reports/report-store";
import { createSqlGuardStore, type ExecuteSql } from "./sql-guard-store";

/** Runs statements on Neon Postgres over HTTP (one statement per request, no open connections). */
function createNeonExecutor(databaseUrl: string): ExecuteSql {
  const db = drizzle({ client: neon(databaseUrl) });
  return (query) => db.execute(query);
}

/** Guards backed by Neon Postgres. */
export function createNeonGuardStore(databaseUrl: string): GuardStore {
  return createSqlGuardStore(createNeonExecutor(databaseUrl));
}

/** Guards, saved reports and leads, all on the same Neon database. */
export function createNeonStores(databaseUrl: string): { guard: GuardStore; reports: ReportStore; leads: LeadStore } {
  const execute = createNeonExecutor(databaseUrl);
  return {
    guard: createSqlGuardStore(execute),
    reports: createSqlReportStore(execute),
    leads: createSqlLeadStore(execute),
  };
}
