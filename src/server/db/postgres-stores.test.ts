import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  PRODUCTION_CATALOG,
  PRODUCTION_PRICING_SOURCES,
  PRODUCTION_QUALITY_TIERS,
  PRODUCTION_RATING_SOURCES,
} from "@/engine/production-inputs";
import { readEmailConfig, readStorageConfig } from "../config";
import type { SendEmail } from "../email/send-email";
import { submitLead } from "../leads/service";
import { createReport, getPublicReport } from "../reports/service";
import { createDbStores } from "./postgres-stores";

/**
 * The production driver (postgres.js over TCP, prepared statements off as for Supabase's
 * transaction pooler) against a real Postgres wire-protocol server: PGlite served on a local
 * socket, with the migrations applied. Checks that rows come back in the shapes the services
 * expect (timestamps, JSON, numbers) and that the atomic statements still hold.
 */

const PORT = 56_000 + Math.floor(Math.random() * 1_000);
const DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres`;
const MIGRATIONS_DIR = new URL("../../../drizzle/", import.meta.url);
const NOW = new Date("2026-12-19T10:00:00Z");
const ENV = {
  DATABASE_URL,
  RATE_LIMIT_SALT: "0123456789abcdef",
  RESEND_API_KEY: "re_test",
  EMAIL_FROM: "TokenWise <reports@example.com>",
  SITE_URL: "https://tokenwise.example.com",
};
const INPUTS = {
  catalog: PRODUCTION_CATALOG,
  tiers: PRODUCTION_QUALITY_TIERS,
  pricingSources: PRODUCTION_PRICING_SOURCES,
  ratingSources: PRODUCTION_RATING_SOURCES,
};
const WORKLOAD = {
  lines: [
    {
      id: "a",
      label: "Support bot",
      providerId: "openai",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 40_000,
      avgInputTokens: 3_000,
      avgOutputTokens: 400,
      taskType: "chat",
      qualityRequirement: "good_enough",
      cacheablePrefixShare: 0.6,
      batchableShare: 0,
    },
  ],
};

let server: PGLiteSocketServer;

beforeAll(async () => {
  const db = new PGlite();
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()) {
    for (const statement of readFileSync(new URL(file, MIGRATIONS_DIR), "utf8").split("--> statement-breakpoint")) {
      if (statement.trim()) await db.exec(statement);
    }
  }
  server = new PGLiteSocketServer({ db, port: PORT, host: "127.0.0.1" });
  await server.start();
});

afterAll(async () => {
  await server?.stop();
});

describe("postgres.js stores against a Postgres server", () => {
  it("saves and reads a report, then stores a lead and records the email", async () => {
    const stores = createDbStores(DATABASE_URL);
    const created = await createReport(WORKLOAD, {
      storage: readStorageConfig(ENV),
      reports: stores.reports,
      guard: stores.guard,
      inputs: INPUTS,
      clientIp: "203.0.113.1",
      now: NOW,
    });
    expect(created.httpStatus).toBe(201);
    if (created.body.status !== "ok") throw new Error("not saved");
    const id = created.body.id;

    const report = await getPublicReport(id, stores.reports);
    expect(report?.createdAt).toBe(NOW.toISOString());
    expect(report?.report.totals.baselineMonthlyUsd).toBeGreaterThan(0);
    expect(JSON.stringify(report)).not.toContain("Support bot");

    const send = vi.fn<SendEmail>(async () => ({ ok: true, messageId: "msg_1" }));
    const deps = {
      storage: readStorageConfig(ENV),
      email: readEmailConfig(ENV),
      reports: stores.reports,
      leads: stores.leads,
      guard: stores.guard,
      sendEmail: send,
      clientIp: "203.0.113.1",
      now: NOW,
    };
    const lead = { email: "jane@example.com", company: "Acme", intent: "save_report", reportId: id };
    expect((await submitLead(lead, deps)).body).toMatchObject({ email: "sent" });
    expect((await submitLead(lead, deps)).body).toMatchObject({ email: "already_sent" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("keeps rate limits atomic across pooled connections", async () => {
    const { guard } = createDbStores(DATABASE_URL);
    const windowStart = new Date("2026-12-19T10:00:00Z");
    const results = await Promise.all(
      Array.from({ length: 20 }, () => guard.consumeRateLimit({ scope: "intake", keyHash: "k", windowStart, limit: 4 })),
    );
    expect(results.filter(Boolean)).toHaveLength(4);
  });
});
