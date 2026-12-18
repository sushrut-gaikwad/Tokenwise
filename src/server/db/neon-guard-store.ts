import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { GuardStore } from "../guard-store";
import { createSqlGuardStore } from "./sql-guard-store";

/** Guards backed by Neon Postgres over HTTP (one statement per request, no open connections). */
export function createNeonGuardStore(databaseUrl: string): GuardStore {
  const db = drizzle({ client: neon(databaseUrl) });
  return createSqlGuardStore((query) => db.execute(query));
}
