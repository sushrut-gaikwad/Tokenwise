import { beforeEach, describe, expect, it, vi } from "vitest";
import { REPORT_ID_PATTERN } from "@/domain";
import {
  PRODUCTION_CATALOG,
  PRODUCTION_PRICING_SOURCES,
  PRODUCTION_QUALITY_TIERS,
  PRODUCTION_RATING_SOURCES,
} from "@/engine/production-inputs";
import { readEmailConfig, readStorageConfig } from "../config";
import { createSqlGuardStore } from "../db/sql-guard-store";
import { createTestDatabase } from "../db/test-db";
import type { SendEmail } from "../email/send-email";
import type { GuardStore } from "../guard-store";
import { createSqlLeadStore, type LeadStore } from "../leads/lead-store";
import { MAX_EMAIL_ATTEMPTS, submitLead, type LeadDeps } from "../leads/service";
import { buildReport } from "../report/build-report";
import { createSqlReportStore, type ReportStore } from "./report-store";
import { createReport, getPublicReport, sanitiseWorkload, type CreateReportDeps } from "./service";

/**
 * Integration tests: the report and lead services against PGlite (real Postgres in WASM) with the
 * real migrations, the real pricing catalogue and the real engine. Only email sending is faked.
 */

const INPUTS = {
  catalog: PRODUCTION_CATALOG,
  tiers: PRODUCTION_QUALITY_TIERS,
  pricingSources: PRODUCTION_PRICING_SOURCES,
  ratingSources: PRODUCTION_RATING_SOURCES,
};

const ENV = {
  DATABASE_URL: "postgres://u:p@localhost/db",
  RATE_LIMIT_SALT: "0123456789abcdef",
  REPORT_RATE_LIMIT_PER_HOUR: "50",
  LEAD_RATE_LIMIT_PER_HOUR: "50",
  RESEND_API_KEY: "re_test",
  EMAIL_FROM: "TokenWise <reports@example.com>",
  SITE_URL: "https://tokenwise.example.com/",
};

const NOW = new Date("2026-12-19T10:00:00Z");

const WORKLOAD = {
  lines: [
    {
      id: "client-chosen-id-acme",
      label: "Acme Corp support bot (jane@acme.com)",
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

interface Harness {
  guard: GuardStore;
  reports: ReportStore;
  leads: LeadStore;
  query: (text: string) => Promise<unknown[]>;
}

async function harness(): Promise<Harness> {
  const { execute, query } = await createTestDatabase();
  return {
    guard: createSqlGuardStore(execute),
    reports: createSqlReportStore(execute),
    leads: createSqlLeadStore(execute),
    query,
  };
}

function reportDeps(h: Harness, env: Record<string, string> = ENV, overrides: Partial<CreateReportDeps> = {}): CreateReportDeps {
  return {
    storage: readStorageConfig(env),
    reports: h.reports,
    guard: h.guard,
    inputs: INPUTS,
    clientIp: "203.0.113.7",
    now: NOW,
    ...overrides,
  };
}

async function saveReport(h: Harness): Promise<string> {
  const result = await createReport(WORKLOAD, reportDeps(h));
  if (result.body.status !== "ok") throw new Error(`report not saved: ${result.body.message}`);
  return result.body.id;
}

const okSender = () => vi.fn<SendEmail>(async () => ({ ok: true, messageId: "msg_123" }));

function leadDeps(h: Harness, sendEmail: SendEmail | null, env: Record<string, string> = ENV): LeadDeps {
  return {
    storage: readStorageConfig(env),
    email: readEmailConfig(env),
    reports: h.reports,
    leads: h.leads,
    guard: h.guard,
    sendEmail,
    clientIp: "203.0.113.7",
    now: NOW,
  };
}

const lead = (reportId: string, extra: Record<string, unknown> = {}) => ({
  email: "Jane@Example.com ",
  company: "Acme",
  role: "CTO",
  spendBand: "1k_10k",
  intent: "save_report",
  reportId,
  ...extra,
});

describe("POST /api/reports service", () => {
  let h: Harness;
  beforeEach(async () => {
    h = await harness();
  });

  it("stores a sanitised workload and results recomputed on the server", async () => {
    const result = await createReport(WORKLOAD, reportDeps(h));
    expect(result.httpStatus).toBe(201);
    if (result.body.status !== "ok") throw new Error("expected ok");
    expect(result.body.id).toMatch(REPORT_ID_PATTERN);
    expect(result.body.path).toBe(`/reports/${result.body.id}`);

    const [row] = (await h.query("SELECT * FROM reports")) as Record<string, unknown>[];
    const stored = JSON.stringify(row);
    // Free text the visitor typed is gone; ids are replaced.
    expect(stored).not.toContain("Acme");
    expect(stored).not.toContain("jane@acme.com");
    expect(stored).not.toContain("client-chosen-id");
    expect(row?.workload).toEqual(sanitiseWorkload(WORKLOAD as never));
    // The stored result is exactly what the engine computes for the sanitised workload.
    const expected = buildReport(sanitiseWorkload(WORKLOAD as never), INPUTS);
    if (!expected.ok) throw new Error("engine failed");
    expect(row?.result).toEqual(JSON.parse(JSON.stringify(expected.payload)));
    expect(row?.pricing_catalog_version).toBe(PRODUCTION_CATALOG.version);
    expect(new Date(row?.created_at as string).toISOString()).toBe(NOW.toISOString());
  });

  it("refuses results supplied by the client and invalid workloads, storing nothing", async () => {
    const withResults = { ...WORKLOAD, report: { totals: { savingsMonthlyUsd: 1e9 } } };
    expect((await createReport(withResults, reportDeps(h))).httpStatus).toBe(400);
    expect((await createReport({ lines: [] }, reportDeps(h))).httpStatus).toBe(400);
    expect((await createReport("nope", reportDeps(h))).httpStatus).toBe(400);
    expect(await h.query("SELECT id FROM reports")).toHaveLength(0);
  });

  it("is switched off without database configuration", async () => {
    const result = await createReport(WORKLOAD, reportDeps(h, {}));
    expect(result.httpStatus).toBe(503);
  });

  it("rate-limits saves per client", async () => {
    const deps = reportDeps(h, { ...ENV, REPORT_RATE_LIMIT_PER_HOUR: "2" });
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await createReport(WORKLOAD, deps)).httpStatus);
    expect(statuses).toEqual([201, 201, 429]);
    // Another client is unaffected.
    expect((await createReport(WORKLOAD, { ...deps, clientIp: "198.51.100.1" })).httpStatus).toBe(201);
  });
});

describe("GET /api/reports/[id] service", () => {
  it("returns only the public fields, never lead data", async () => {
    const h = await harness();
    const id = await saveReport(h);
    await submitLead(lead(id), leadDeps(h, okSender()));

    const report = await getPublicReport(id, h.reports);
    expect(report).not.toBeNull();
    expect(Object.keys(report ?? {}).sort()).toEqual(
      ["createdAt", "id", "pricingCatalogVersion", "report", "sources", "workload"].sort(),
    );
    const json = JSON.stringify(report);
    expect(json.toLowerCase()).not.toContain("jane@example.com");
    expect(json).not.toContain("Acme");
    expect(json).not.toContain("CTO");
  });

  it("returns null for unknown or malformed ids without querying for junk", async () => {
    const h = await harness();
    const findReport = vi.spyOn(h.reports, "findReport");
    expect(await getPublicReport("AAAAAAAAAAAAAAAAAAAAAA", h.reports)).toBeNull();
    expect(await getPublicReport("' OR 1=1 --", h.reports)).toBeNull();
    expect(await getPublicReport("../../etc", h.reports)).toBeNull();
    expect(findReport).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/leads service", () => {
  let h: Harness;
  let reportId: string;
  beforeEach(async () => {
    h = await harness();
    reportId = await saveReport(h);
  });

  it("stores the lead privately and emails the report link once", async () => {
    const send = okSender();
    const result = await submitLead(lead(reportId), leadDeps(h, send));
    expect(result.httpStatus).toBe(200);
    expect(result.body).toMatchObject({ status: "ok", email: "sent", reportPath: `/reports/${reportId}` });

    expect(send).toHaveBeenCalledTimes(1);
    const call = send.mock.calls[0]?.[0];
    expect(call?.to).toBe("jane@example.com");
    expect(call?.content.text).toContain(`https://tokenwise.example.com/reports/${reportId}`);
    expect(call?.content.html).toContain(`https://tokenwise.example.com/reports/${reportId}`);
    expect(call?.idempotencyKey).toMatch(/^lead-/);

    const rows = (await h.query("SELECT * FROM leads")) as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      report_id: reportId,
      email: "jane@example.com",
      company: "Acme",
      role: "CTO",
      spend_band: "1k_10k",
      intent: "save_report",
      email_status: "sent",
      email_message_id: "msg_123",
      email_attempts: 1,
    });
    // The rate-limit table holds hashes only.
    expect(JSON.stringify(await h.query("SELECT * FROM rate_limits"))).not.toContain("example.com");
  });

  it("handles a duplicate submission without a second row or a second email", async () => {
    const send = okSender();
    await submitLead(lead(reportId), leadDeps(h, send));
    const again = await submitLead(lead(reportId, { company: "", role: "VP Engineering" }), leadDeps(h, send));
    expect(again.body).toMatchObject({ status: "ok", email: "already_sent" });
    expect(send).toHaveBeenCalledTimes(1);

    const rows = (await h.query("SELECT company, role, submissions FROM leads")) as Record<string, unknown>[];
    // Blank optional fields keep the earlier value; given ones replace it.
    expect(rows).toEqual([{ company: "Acme", role: "VP Engineering", submissions: 2 }]);
  });

  it("sends one email when the same lead is submitted many times at once", async () => {
    const send = vi.fn<SendEmail>(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { ok: true, messageId: "msg_1" };
    });
    const results = await Promise.all(Array.from({ length: 5 }, () => submitLead(lead(reportId), leadDeps(h, send))));
    expect(send).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r.body.status === "ok" && r.body.email === "sent")).toHaveLength(1);
    expect(await h.query("SELECT id FROM leads")).toHaveLength(1);
  });

  it("keeps the lead and says so honestly when the email fails", async () => {
    const failing = vi.fn<SendEmail>(async () => ({ ok: false, error: "invalid_from_address" }));
    const result = await submitLead(lead(reportId), leadDeps(h, failing));
    expect(result.body).toMatchObject({ status: "ok", email: "failed" });
    const message = result.body.status === "ok" ? result.body.message : "";
    expect(message).toMatch(/couldn't send/);
    expect(message).not.toMatch(/sent the report/);
    expect(await h.query("SELECT email_status, email_error FROM leads")).toEqual([
      { email_status: "failed", email_error: "invalid_from_address" },
    ]);

    // A later submission retries with the same idempotency key.
    const send = okSender();
    const retry = await submitLead(lead(reportId), leadDeps(h, send));
    expect(retry.body).toMatchObject({ email: "sent" });
    expect(send.mock.calls[0]?.[0].idempotencyKey).toBe(failing.mock.calls[0]?.[0].idempotencyKey);
  });

  it("doesn't claim either outcome when the provider times out", async () => {
    const timeout = vi.fn<SendEmail>(async () => ({ ok: false, error: "timeout", uncertain: true }));
    const result = await submitLead(lead(reportId), leadDeps(h, timeout));
    expect(result.body).toMatchObject({ status: "ok", email: "unconfirmed" });
    expect(await h.query("SELECT id FROM leads")).toHaveLength(1);
  });

  it("stops retrying after the attempt limit", async () => {
    const failing = vi.fn<SendEmail>(async () => ({ ok: false, error: "internal_server_error" }));
    for (let i = 0; i < MAX_EMAIL_ATTEMPTS + 2; i++) await submitLead(lead(reportId), leadDeps(h, failing));
    expect(failing).toHaveBeenCalledTimes(MAX_EMAIL_ATTEMPTS);
  });

  it("stores the lead without sending when email isn't configured", async () => {
    const noEmail = { ...ENV, RESEND_API_KEY: "" };
    const result = await submitLead(lead(reportId), leadDeps(h, null, noEmail));
    expect(result.body).toMatchObject({ status: "ok", email: "not_configured" });
    expect(await h.query("SELECT email_status FROM leads")).toEqual([{ email_status: "not_configured" }]);
  });

  it("limits emails per recipient and per day, but still stores the lead", async () => {
    const send = okSender();
    const env = { ...ENV, EMAIL_PER_RECIPIENT_DAILY_LIMIT: "2" };
    const ids = [reportId, await saveReport(h), await saveReport(h)];
    const outcomes = [];
    for (const id of ids) {
      const r = await submitLead(lead(id), leadDeps(h, send, env));
      outcomes.push(r.body.status === "ok" ? r.body.email : r.body.status);
    }
    expect(outcomes).toEqual(["sent", "sent", "limit_reached"]);
    expect(await h.query("SELECT id FROM leads")).toHaveLength(3);

    const global = { ...ENV, EMAIL_DAILY_LIMIT: "2" };
    const r = await submitLead(lead(ids[0] as string, { email: "someone@else.com" }), leadDeps(h, send, global));
    expect(r.body).toMatchObject({ email: "limit_reached" });
  });

  it("rejects unknown reports, invalid emails and rate-limited clients without storing", async () => {
    const send = okSender();
    expect((await submitLead(lead("AAAAAAAAAAAAAAAAAAAAAA"), leadDeps(h, send))).httpStatus).toBe(404);
    expect((await submitLead(lead(reportId, { email: "not-an-email" }), leadDeps(h, send))).httpStatus).toBe(400);
    expect((await submitLead(lead(reportId, { unexpected: "field" }), leadDeps(h, send))).httpStatus).toBe(400);
    expect(await h.query("SELECT id FROM leads")).toHaveLength(0);

    // Every request above counted against this client, even the refused ones; use a fresh one.
    const limited = { ...leadDeps(h, send, { ...ENV, LEAD_RATE_LIMIT_PER_HOUR: "1" }), clientIp: "198.51.100.9" };
    expect((await submitLead(lead(reportId), limited)).httpStatus).toBe(200);
    expect((await submitLead(lead(reportId), limited)).httpStatus).toBe(429);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
