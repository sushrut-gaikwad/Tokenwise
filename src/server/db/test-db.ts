import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { ExecuteSql } from "./sql-guard-store";

/**
 * Test-only: a fresh in-memory Postgres (PGlite, Postgres compiled to WASM) with every migration in
 * drizzle/ applied, so tests run the production SQL against the real schema.
 */
const MIGRATIONS_DIR = new URL("../../../drizzle/", import.meta.url);

export async function createTestDatabase(): Promise<{ execute: ExecuteSql; query: (text: string) => Promise<unknown[]> }> {
  const client = new PGlite();
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()) {
    const migration = readFileSync(new URL(file, MIGRATIONS_DIR), "utf8");
    for (const statement of migration.split("--> statement-breakpoint")) {
      if (statement.trim()) await client.exec(statement);
    }
  }
  const db = drizzle({ client });
  return {
    execute: (query) => db.execute(query),
    query: async (text) => (await client.query(text)).rows,
  };
}
