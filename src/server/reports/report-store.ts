import { sql } from "drizzle-orm";
import type { ExecuteSql } from "../db/sql-guard-store";
import { reports } from "../db/schema";

/** A report row as stored. `workload` and `result` are JSON; they are validated when read. */
export interface ReportRow {
  id: string;
  schemaVersion: number;
  workload: unknown;
  result: unknown;
  pricingCatalogVersion: string;
  createdAt: Date;
}

export interface ReportStore {
  insertReport(row: ReportRow): Promise<void>;
  /** The row, or null if there is none. Values are returned as the driver gives them. */
  findReport(id: string): Promise<Record<string, unknown> | null>;
}

/** Postgres implementation. Supabase in production, PGlite in tests. */
export function createSqlReportStore(execute: ExecuteSql): ReportStore {
  return {
    async insertReport(row) {
      await execute(sql`
        INSERT INTO ${reports} (id, schema_version, workload, result, pricing_catalog_version, created_at)
        VALUES (
          ${row.id},
          ${row.schemaVersion},
          ${JSON.stringify(row.workload)}::jsonb,
          ${JSON.stringify(row.result)}::jsonb,
          ${row.pricingCatalogVersion},
          ${row.createdAt.toISOString()}
        )`);
    },

    async findReport(id) {
      const result = await execute(sql`
        SELECT id, schema_version, workload, result, pricing_catalog_version, created_at
        FROM ${reports}
        WHERE id = ${id}`);
      const row = result.rows[0];
      return row && typeof row === "object" ? (row as Record<string, unknown>) : null;
    },
  };
}
