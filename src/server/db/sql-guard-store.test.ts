import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readIntakeConfig } from "../config";
import type { GuardStore } from "../guard-store";
import { inputTokenUpperBound, worstCaseCostUsd } from "../intake/cost-bound";
import { buildOutputJsonSchema, buildSystemPrompt, buildUserMessage } from "../intake/prompt";
import { runIntake, type CallModel } from "../intake/service";
import { supportBotExtraction, SUPPORT_BOT_DESCRIPTION, TEST_MODELS } from "../intake/test-helpers";
import { createSqlGuardStore } from "./sql-guard-store";

/**
 * These tests run the production SQL statements against PGlite (Postgres compiled to WASM), with
 * the real migration applied. PGlite has a single connection, so statements are serialised; the
 * tests check that the conditional upserts never let concurrent requests past a limit. Safety
 * across many connections relies on Postgres's documented ON CONFLICT DO UPDATE row locking.
 */

const MIGRATIONS_DIR = new URL("../../../drizzle/", import.meta.url);

async function freshStore(): Promise<{ store: GuardStore; query: (text: string) => Promise<unknown[]> }> {
  const client = new PGlite();
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()) {
    const migration = readFileSync(new URL(file, MIGRATIONS_DIR), "utf8");
    for (const statement of migration.split("--> statement-breakpoint")) {
      if (statement.trim()) await client.exec(statement);
    }
  }
  const db = drizzle({ client });
  return {
    store: createSqlGuardStore((query) => db.execute(query)),
    query: async (text) => (await client.query(text)).rows,
  };
}

const DAY = "2026-12-18";

describe("SQL guards under concurrent requests", () => {
  let store: GuardStore;
  let query: (text: string) => Promise<unknown[]>;
  beforeEach(async () => {
    ({ store, query } = await freshStore());
  });

  it("never reserves past the spend cap", async () => {
    // $1.00 cap, $0.03 per reservation → floor(1 / 0.03) = 33 fit, 34 × 0.03 = 1.02 does not.
    const results = await Promise.all(
      Array.from({ length: 60 }, () => store.reserveBudget({ day: DAY, reserveUsd: 0.03, maxRequests: 1_000, capUsd: 1 })),
    );
    expect(results.filter((r) => r === "ok")).toHaveLength(33);
    expect(results.filter((r) => r === "spend_cap")).toHaveLength(27);
    const [row] = (await query(`SELECT requests, spent_usd FROM llm_daily_usage WHERE day = '${DAY}'`)) as {
      requests: number;
      spent_usd: number;
    }[];
    expect(row?.requests).toBe(33);
    expect(row?.spent_usd).toBeLessThanOrEqual(1);
  });

  it("never exceeds the daily request limit", async () => {
    const results = await Promise.all(
      Array.from({ length: 40 }, () => store.reserveBudget({ day: DAY, reserveUsd: 0.0001, maxRequests: 10, capUsd: 4 })),
    );
    expect(results.filter((r) => r === "ok")).toHaveLength(10);
    expect(results.filter((r) => r === "request_limit")).toHaveLength(30);
  });

  it("never lets one client past its hourly limit", async () => {
    const windowStart = new Date("2026-12-18T10:00:00Z");
    const results = await Promise.all(
      Array.from({ length: 30 }, () => store.consumeRateLimit({ scope: "intake", keyHash: "abc", windowStart, limit: 5 })),
    );
    expect(results.filter(Boolean)).toHaveLength(5);
    // Other scopes and windows are counted separately.
    expect(await store.consumeRateLimit({ scope: "lead", keyHash: "abc", windowStart, limit: 5 })).toBe(true);
    const nextHour = new Date("2026-12-18T11:00:00Z");
    expect(await store.consumeRateLimit({ scope: "intake", keyHash: "abc", windowStart: nextHour, limit: 5 })).toBe(true);
  });

  it("replaces a reservation with the actual cost", async () => {
    await store.reserveBudget({ day: DAY, reserveUsd: 0.5, maxRequests: 10, capUsd: 1 });
    await store.settleBudget({ day: DAY, reserveUsd: 0.5, actualUsd: 0.01 });
    const [row] = (await query(`SELECT spent_usd FROM llm_daily_usage WHERE day = '${DAY}'`)) as { spent_usd: number }[];
    expect(row?.spent_usd).toBeCloseTo(0.01, 12);
  });

  it("refuses impossible reservations without touching the table", async () => {
    expect(await store.reserveBudget({ day: DAY, reserveUsd: 2, maxRequests: 10, capUsd: 1 })).toBe("spend_cap");
    expect(await store.reserveBudget({ day: DAY, reserveUsd: Number.NaN, maxRequests: 10, capUsd: 1 })).toBe("spend_cap");
    expect(await store.reserveBudget({ day: DAY, reserveUsd: 0.1, maxRequests: 0, capUsd: 1 })).toBe("request_limit");
    expect(await query("SELECT * FROM llm_daily_usage")).toHaveLength(0);
  });
});

describe("intake pipeline: concurrent budget exhaustion end to end", () => {
  const ENV = {
    GROQ_API_KEY: "test",
    DATABASE_URL: "postgres://u:p@localhost/db",
    LLM_DAILY_REQUEST_LIMIT: "1000",
    INTAKE_RATE_LIMIT_PER_HOUR: "100",
    RATE_LIMIT_SALT: "0123456789abcdef",
  };
  const PRICING = { inputPerMTok: 0.17, outputPerMTok: 0.36 };
  const NOW = new Date("2026-12-18T10:00:00Z");

  /** The worst-case reservation one call makes, computed from the same inputs. */
  const reserve = worstCaseCostUsd(
    inputTokenUpperBound([
      buildSystemPrompt(TEST_MODELS),
      buildUserMessage(SUPPORT_BOT_DESCRIPTION),
      JSON.stringify(buildOutputJsonSchema(TEST_MODELS)),
    ]),
    2_048,
    PRICING,
  );

  it("calls the provider only as many times as the budget allows", async () => {
    const { store, query } = await freshStore();
    const fits = 4;
    const capUsd = reserve * fits + reserve / 2; // room for 4 reservations, not 5
    // Slow model: every reservation happens before any call settles.
    const callModel = vi.fn<CallModel>(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return {
        ok: true,
        content: JSON.stringify(supportBotExtraction()),
        finishReason: "stop",
        usage: { promptTokens: 1_500, completionTokens: 400 },
      };
    });
    const config = readIntakeConfig({ ...ENV, LLM_DAILY_SPEND_CAP_USD: String(capUsd) });

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        runIntake(
          { description: SUPPORT_BOT_DESCRIPTION },
          { config, store, callModel, models: TEST_MODELS, pricing: PRICING, clientIp: `10.0.0.${i}`, now: NOW },
        ),
      ),
    );

    expect(callModel).toHaveBeenCalledTimes(fits);
    expect(results.filter((r) => r.httpStatus === 200)).toHaveLength(fits);
    expect(results.filter((r) => r.body.status === "fallback" && r.body.reason === "budget_exhausted")).toHaveLength(16);
    // After settling, the recorded spend is the actual cost of the calls made: 4 × (1500 × 0.17 + 400 × 0.36) / 1M.
    const [row] = (await query(`SELECT spent_usd FROM llm_daily_usage WHERE day = '2026-12-18'`)) as { spent_usd: number }[];
    expect(row?.spent_usd).toBeCloseTo((fits * (1_500 * 0.17 + 400 * 0.36)) / 1_000_000, 12);
    expect(row?.spent_usd).toBeLessThanOrEqual(capUsd);
  });

  it("keeps the worst-case reservation when a call times out (it may still be billed)", async () => {
    const { store, query } = await freshStore();
    const config = readIntakeConfig({ ...ENV, LLM_DAILY_SPEND_CAP_USD: "1" });
    const result = await runIntake(
      { description: SUPPORT_BOT_DESCRIPTION },
      {
        config,
        store,
        callModel: async () => ({ ok: false, error: "timeout" }),
        models: TEST_MODELS,
        pricing: PRICING,
        clientIp: "10.0.0.1",
        now: NOW,
      },
    );
    expect(result.body).toMatchObject({ reason: "timeout" });
    const [row] = (await query(`SELECT spent_usd FROM llm_daily_usage WHERE day = '2026-12-18'`)) as { spent_usd: number }[];
    expect(row?.spent_usd).toBeCloseTo(reserve, 12);
  });
});
