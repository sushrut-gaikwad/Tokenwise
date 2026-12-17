import { describe, expect, it } from "vitest";
import rawTiers from "@/data/quality-tiers.json";
import { TASK_TYPES, tierMeetsRequirement, type WorkloadLine } from "@/domain";
import { optimiseWorkload } from "./optimise";
import { PRODUCTION_CATALOG, PRODUCTION_QUALITY_TIERS } from "./production-inputs";
import { normaliseQualityTiers } from "./tier-adapter";

type RawRating = { tier: string | null; basis: string; evidence: { source: string }[] };

/** Raw rating lookup straight from the JSON, independent of the adapter. */
function rawRating(providerId: string, modelId: string, taskType: string): RawRating | undefined {
  const placement = rawTiers.placements.find((p) => p.providerId === providerId && p.modelId === modelId);
  return (placement?.ratings as Record<string, RawRating> | undefined)?.[taskType];
}

const clone = <T>(value: T): T => structuredClone(value);

function firstPlacement(tiers: typeof rawTiers) {
  const placement = tiers.placements[0];
  if (!placement) throw new Error("tier file has no placements");
  return placement;
}

describe("normaliseQualityTiers (real tier file)", () => {
  it("keeps every rated placement and drops every unknown one", () => {
    const rated = rawTiers.placements.flatMap((p) =>
      TASK_TYPES.filter((task) => (p.ratings as Record<string, RawRating>)[task]?.tier !== null).map(
        (task) => `${p.providerId}/${p.modelId}/${task}`,
      ),
    );
    const loaded = PRODUCTION_QUALITY_TIERS.map((e) => `${e.providerId}/${e.modelId}/${e.taskType}`);
    expect(loaded.sort()).toEqual(rated.sort());
  });

  it("copies tier, basis and evidence URLs exactly", () => {
    for (const entry of PRODUCTION_QUALITY_TIERS) {
      const raw = rawRating(entry.providerId, entry.modelId, entry.taskType);
      expect(raw?.tier).toBe(entry.tier);
      expect(raw?.basis).toBe(entry.basis);
      const urls = raw?.evidence.map((e) => (rawTiers.sources as Record<string, { url: string }>)[e.source]?.url);
      expect(entry.sourceUrls).toEqual([...new Set(urls)]);
    }
  });

  it("rejects tiers rated against a different pricing catalogue", () => {
    const stale = { ...clone(rawTiers), pricingCatalogVersion: "1999-01-01" };
    expect(() => normaliseQualityTiers(stale, PRODUCTION_CATALOG)).toThrow(/rated against pricing catalogue/);
  });

  it("rejects models missing from the catalogue, unknown sources and over-reaching provider docs", () => {
    const unknownModel = clone(rawTiers);
    firstPlacement(unknownModel).modelId = "not-a-model";
    expect(() => normaliseQualityTiers(unknownModel, PRODUCTION_CATALOG)).toThrow(/not in the pricing catalogue/);

    const badSource = clone(rawTiers);
    (firstPlacement(badSource).ratings.chat as RawRating).evidence = [{ source: "nope" }];
    expect(() => normaliseQualityTiers(badSource, PRODUCTION_CATALOG)).toThrow(/unknown source/);

    const docFrontier = clone(rawTiers);
    const chat = firstPlacement(docFrontier).ratings.chat as RawRating;
    chat.tier = "frontier";
    chat.basis = "provider-doc";
    expect(() => normaliseQualityTiers(docFrontier, PRODUCTION_CATALOG)).toThrow(/basic tier/);
  });
});

describe("production engine with real tiers", () => {
  const line: WorkloadLine = {
    id: "line-1",
    providerId: "anthropic",
    modelId: "claude-fable-5-2",
    requestsPerMonth: 40_000,
    avgInputTokens: 3_000,
    avgOutputTokens: 400,
    taskType: "chat",
    qualityRequirement: "good_enough",
    cacheablePrefixShare: 0.6,
    batchableShare: 0.2,
  };

  it("only recommends models whose sourced rating meets the requirement", () => {
    for (const qualityRequirement of ["must_stay_frontier", "good_enough", "cheapest_that_works"] as const) {
      for (const taskType of TASK_TYPES) {
        const report = optimiseWorkload(
          { lines: [{ ...line, qualityRequirement, taskType }] },
          PRODUCTION_CATALOG,
          PRODUCTION_QUALITY_TIERS,
        );
        const result = report.lines[0];
        if (!result) throw new Error("no line result");
        const recommended = [...result.topOptions, ...result.strategy.allocations.filter((a) => a.modelId !== line.modelId)];
        for (const option of recommended) {
          const raw = rawRating(option.providerId, option.modelId, taskType);
          expect(raw?.tier, `${option.modelId} for ${taskType}`).not.toBeNull();
          expect(tierMeetsRequirement(raw?.tier as "frontier" | "strong" | "basic", qualityRequirement)).toBe(true);
        }
        const l = result.leverSavingsMonthlyUsd;
        expect(l.downgrade + l.routing + l.caching + l.batch + l.commitment).toBeCloseTo(
          result.savingsAfterCommitmentMonthlyUsd,
          6,
        );
        expect(result.savingsBeforeCommitmentMonthlyUsd).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("prices the baseline from the catalogue's verified Fable 5.2 prices", () => {
    // 40,000 × (3000 × $8 + 400 × $40) / 1M = $1,600
    const report = optimiseWorkload({ lines: [line] }, PRODUCTION_CATALOG, PRODUCTION_QUALITY_TIERS);
    expect(report.lines[0]?.baselineMonthlyUsd).toBeCloseTo(1600, 9);
  });
});
