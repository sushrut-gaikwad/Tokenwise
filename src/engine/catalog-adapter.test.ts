import { describe, expect, it } from "vitest";
import rawCatalog from "@/data/pricing-catalog.json";
import { normaliseCatalog } from "./catalog-adapter";
import { optimiseWorkload } from "./optimise";
import { PRODUCTION_CATALOG, PRODUCTION_QUALITY_TIERS } from "./production-inputs";
import type { EngineModel } from "./types";

const catalog = normaliseCatalog(rawCatalog);

function model(providerId: string, modelId: string): EngineModel {
  const found = catalog.models.find((m) => m.providerId === providerId && m.modelId === modelId);
  if (!found) throw new Error(`missing ${providerId}/${modelId}`);
  return found;
}

describe("normaliseCatalog (real pricing catalogue)", () => {
  it("loads every catalogued model", () => {
    const expected = rawCatalog.providers.reduce((n, p) => n + p.models.length, 0);
    expect(catalog.models).toHaveLength(expected);
    expect(catalog.version).toBe(rawCatalog.catalogVersion);
  });

  it("Anthropic: stacks cache multipliers with the 50% batch discount, marked as derived", () => {
    const sonnet = model("anthropic", "claude-sonnet-5-5");
    const cache = sonnet.standard.cache;
    const batchCache = sonnet.standard.batchCache;
    expect(cache && batchCache).toBeTruthy();
    expect(batchCache?.read.usdPerMTok).toBeCloseTo((cache?.read.usdPerMTok ?? NaN) * 0.5, 12);
    expect(batchCache?.read.provenance).toBe("derived");
    expect(batchCache?.read.derivation).toContain("stack");
    expect(sonnet.minCacheableTokens).toEqual({ tokens: 512, basis: "stated" });
  });

  it("Anthropic: Haiku 5.5 has a long-context band over 100,000 tokens", () => {
    expect(model("anthropic", "claude-haiku-5-5").longContext?.aboveInputTokens).toBe(100_000);
    expect(model("anthropic", "claude-sonnet-5-5").longContext).toBeNull();
  });

  it("OpenAI: no batch × cache stacking; long band without cache or batch prices", () => {
    const sol = model("openai", "gpt-6.2-sol");
    expect(sol.standard.batchCache).toBeNull();
    expect(sol.standard.cache?.writes.map((w) => w.ttlMinutes)).toEqual([30, 720]);
    expect(sol.longContext?.aboveInputTokens).toBe(272_000);
    expect(sol.longContext?.band.cache).toBeNull();
    expect(sol.longContext?.band.batch).toBeNull();
    // Luna has no stated 12h write price: only the 30m lifetime is offered.
    expect(model("openai", "gpt-6-luna").standard.cache?.writes.map((w) => w.ttlMinutes)).toEqual([30]);
  });

  it("Google: batch has its own cached-input price with free writes; real-time write price not stated", () => {
    const carbon = model("google", "gemini-4-carbon");
    expect(carbon.standard.batchCache?.writes[0]?.charge).toMatchObject({ type: "base-input", basis: "no-charge-stated" });
    expect(carbon.standard.cache?.writes[0]?.charge).toMatchObject({ type: "base-input", basis: "not-stated" });
    expect(carbon.cacheReliability).toBe("best-effort");
  });

  it("Mistral: derived cache read and batch prices; never stacked", () => {
    const small = model("mistral", "mistral-small-4-0-26-03");
    const input = small.standard.input.usdPerMTok;
    expect(small.standard.cache?.read.usdPerMTok).toBeCloseTo(input * 0.1, 12);
    expect(small.standard.cache?.read.provenance).toBe("derived");
    expect(small.standard.batch?.input.usdPerMTok).toBeCloseTo(input * 0.5, 12);
    expect(small.standard.batch?.input.provenance).toBe("derived");
    expect(small.standard.batchCache).toBeNull();
    expect(small.maxOutputTokens).toBeNull();
  });

  it("DeepSeek: no batch API", () => {
    expect(model("deepseek", "deepseek-v4-pro").standard.batch).toBeNull();
  });

  it("Groq: no stacking, 2h lifetime, derived batch, conservative minimum", () => {
    const oss = model("groq", "openai/gpt-oss-120b");
    expect(oss.standard.batchCache).toBeNull();
    expect(oss.standard.cache?.writes[0]?.ttlMinutes).toBe(120);
    expect(oss.standard.batch?.input.usdPerMTok).toBeCloseTo(oss.standard.input.usdPerMTok * 0.5, 12);
    expect(oss.standard.batch?.input.provenance).toBe("derived");
    expect(oss.minCacheableTokens).toEqual({ tokens: 1024, basis: "conservative-upper-bound" });
  });

  it("rejects malformed catalogues and providers without encoded rules", () => {
    expect(() => normaliseCatalog({ ...rawCatalog, providers: "nope" })).toThrow();
    const unknownProvider = {
      ...rawCatalog,
      providers: [{ ...rawCatalog.providers[0], providerId: "together" }],
    };
    expect(() => normaliseCatalog(unknownProvider)).toThrow(/No pricing rules/);
  });
});

describe("production inputs", () => {
  it("has no quality tiers yet, so the engine recommends no model change", () => {
    expect(PRODUCTION_QUALITY_TIERS).toEqual([]);
    const report = optimiseWorkload(
      {
        lines: [
          {
            id: "line-1",
            providerId: "anthropic",
            modelId: "claude-fable-5-2",
            requestsPerMonth: 40_000,
            avgInputTokens: 3_000,
            avgOutputTokens: 400,
            taskType: "chat",
            qualityRequirement: "good_enough",
            cacheablePrefixShare: 0.6,
            batchableShare: 0,
          },
        ],
      },
      PRODUCTION_CATALOG,
      PRODUCTION_QUALITY_TIERS,
    );
    const line = report.lines[0];
    expect(line?.strategy.kind).toBe("stay");
    expect(line?.warnings.map((w) => w.code)).toContain("no-rated-alternatives");
    // Baseline from the catalogue's verified Fable 5.2 prices ($8 in / $40 out):
    // 40,000 × (3000×8 + 400×40)/1M = 40,000 × 0.04 = 1600
    expect(line?.baselineMonthlyUsd).toBeCloseTo(1600, 9);
    expect(line?.leverSavingsMonthlyUsd.caching).toBeGreaterThan(0);
  });
});
