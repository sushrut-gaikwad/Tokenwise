import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import type { QualityRequirement, WorkloadLine } from "@/domain";
import { EngineInputError, optimiseWorkload, type LineResult } from "./optimise";
import {
  BASIC,
  FIXTURE_CATALOG,
  FRONTIER,
  LONG,
  NO_BATCH,
  STRONG,
  makeLine,
  rate,
} from "./test-fixtures";
import { DEFAULT_ASSUMPTIONS, type QualityTierEntry } from "./types";

const DIGITS = 9;

function run(line: Partial<WorkloadLine>, tiers: QualityTierEntry[] = []): LineResult {
  const report = optimiseWorkload({ lines: [makeLine(line)] }, FIXTURE_CATALOG, tiers);
  const result = report.lines[0];
  if (!result) throw new Error("no line result");
  return result;
}

const codes = (r: LineResult) => r.warnings.map((w) => w.code);
const leverSum = (r: LineResult) => {
  const l = r.leverSavingsMonthlyUsd;
  return l.downgrade + l.routing + l.caching + l.batch + l.commitment;
};

describe("missing quality tiers", () => {
  it("recommends no model change when nothing is rated", () => {
    // Current: Fixture Frontier, 10,000 × (2000×$10 + 500×$50)/1M = $450
    const r = run({}, []);
    expect(r.strategy.kind).toBe("stay");
    expect(r.baselineMonthlyUsd).toBeCloseTo(450, DIGITS);
    expect(r.leverSavingsMonthlyUsd.downgrade).toBe(0);
    expect(r.leverSavingsMonthlyUsd.routing).toBe(0);
    expect(r.topOptions).toEqual([]);
    expect(codes(r)).toEqual(expect.arrayContaining(["no-rated-alternatives", "unrated-models-excluded"]));
    expect(r.warnings.find((w) => w.code === "unrated-models-excluded")?.message).toContain("4 models");
  });
});

describe("quality enforcement", () => {
  const tiers = [rate(STRONG, "chat", "strong"), rate(BASIC, "chat", "basic")];

  it("never recommends a model below the required tier", () => {
    // good_enough needs ≥ strong: Basic ($15) is cheaper but not eligible; Strong costs
    // 10,000 × (2000×$2 + 500×$10)/1M = $90.
    const r = run({ qualityRequirement: "good_enough" }, tiers);
    expect(r.strategy.kind).toBe("downgrade");
    expect(r.strategy.allocations[0]?.modelId).toBe(STRONG.modelId);
    expect(r.optimisedBeforeCommitmentMonthlyUsd).toBeCloseTo(90, DIGITS);
    expect(r.topOptions.map((o) => o.modelId)).toEqual([STRONG.modelId]);
  });

  it("allows the basic tier for 'cheapest that works'", () => {
    // Basic: 10,000 × (2000×$0.5 + 500×$1)/1M = $15
    const r = run({ qualityRequirement: "cheapest_that_works" }, tiers);
    expect(r.strategy.allocations[0]?.modelId).toBe(BASIC.modelId);
    expect(r.optimisedBeforeCommitmentMonthlyUsd).toBeCloseTo(15, DIGITS);
    expect(r.topOptions.map((o) => o.modelId)).toEqual([BASIC.modelId, STRONG.modelId]);
  });

  it("only allows frontier-rated models and disables routing for 'must stay frontier'", () => {
    // Long is rated frontier: 10,000 × (2000×$4 + 500×$20)/1M = $180. Strong is not eligible.
    const r = run({ qualityRequirement: "must_stay_frontier" }, [...tiers, rate(LONG, "chat", "frontier")]);
    expect(r.strategy.allocations[0]?.modelId).toBe(LONG.modelId);
    expect(r.optimisedBeforeCommitmentMonthlyUsd).toBeCloseTo(180, DIGITS);
    expect(r.evaluatedStrategies.some((s) => s.kind === "routing")).toBe(false);
    expect(codes(r)).toContain("routing-disabled-frontier");
  });

  it("uses tiers for the line's task type only", () => {
    const r = run({ taskType: "code_generation" }, tiers); // tiers are for chat only
    expect(r.strategy.kind).toBe("stay");
    expect(codes(r)).toContain("no-rated-alternatives");
  });
});

describe("rating evidence", () => {
  it("exposes the tier basis and warns when a recommendation rests on a proxy", () => {
    const r = run({}, [rate(STRONG, "chat", "strong", "proxy-benchmark")]);
    expect(r.strategy.allocations[0]?.modelId).toBe(STRONG.modelId);
    expect(r.topOptions[0]?.tierBasis).toBe("proxy-benchmark");
    expect(r.topOptions[0]?.tradeOff).toContain("general-capability index");
    expect(codes(r)).toContain("tier-from-proxy");
  });

  it("rejects a provider-doc rating above basic", () => {
    expect(() => run({}, [rate(STRONG, "chat", "strong", "provider-doc")])).toThrow(ZodError);
  });
});

describe("downgrade and routing are alternatives, never added", () => {
  const tiers = [rate(STRONG, "chat", "strong")];

  it("prices routing as a split of traffic across both models", () => {
    // Routing 30% to Strong: 0.7 × $450 + 0.3 × $90 = $342 (no caching/batch, so linear).
    const r = run({}, tiers);
    const routing = r.evaluatedStrategies.find((s) => s.kind === "routing");
    expect(routing?.optimisedMonthlyUsd).toBeCloseTo(342, DIGITS);
    expect(routing?.target?.modelId).toBe(STRONG.modelId);
  });

  it("applies only the cheapest strategy's model-change saving", () => {
    // Downgrade saves 450 − 90 = 360. Routing would save 108; the two are never summed.
    const r = run({}, tiers);
    expect(r.strategy.kind).toBe("downgrade");
    expect(r.leverSavingsMonthlyUsd.downgrade).toBeCloseTo(360, DIGITS);
    expect(r.leverSavingsMonthlyUsd.routing).toBe(0);
    expect(r.savingsBeforeCommitmentMonthlyUsd).toBeCloseTo(360, DIGITS);
  });

  it("follows the configured routing share", () => {
    const report = optimiseWorkload({ lines: [makeLine()] }, FIXTURE_CATALOG, tiers, {
      ...DEFAULT_ASSUMPTIONS,
      routingShare: 0.5,
    });
    const routing = report.lines[0]?.evaluatedStrategies.find((s) => s.kind === "routing");
    expect(routing?.optimisedMonthlyUsd).toBeCloseTo(0.5 * 450 + 0.5 * 90, DIGITS);
  });
});

describe("no double counting across levers", () => {
  it("computes caching and batch on the recommended model and reconciles exactly", () => {
    // 100,000 req, I = 2000, O = 500, prefix 50%, batchable 40%. Recommend Strong.
    // Baseline (Frontier list):            100,000 × 0.045 = 4500
    // Strong list:                        100,000 × 0.009 = 900    → downgrade 3600
    // Strong cached (5m, h=0.9):  1000×(0.18+0.25)/1M + 0.002 + 0.005 = 0.00743 → 743 → caching 157
    // Strong batch+cache (5m):    1000×(0.09+0.125)/1M + 0.001 + 0.0025 = 0.003715
    // Final: 100,000 × (0.6×0.00743 + 0.4×0.003715) = 594.4 → batch 148.6
    // Commitment: 0.2 × 594.4 = 118.88 → after commitment 475.52
    const r = run(
      { requestsPerMonth: 100_000, cacheablePrefixShare: 0.5, batchableShare: 0.4 },
      [rate(STRONG, "chat", "strong")],
    );
    const l = r.leverSavingsMonthlyUsd;
    expect(r.baselineMonthlyUsd).toBeCloseTo(4500, DIGITS);
    expect(l.downgrade).toBeCloseTo(3600, DIGITS);
    expect(l.caching).toBeCloseTo(157, DIGITS);
    expect(l.batch).toBeCloseTo(148.6, DIGITS);
    expect(l.commitment).toBeCloseTo(118.88, DIGITS);
    expect(r.optimisedBeforeCommitmentMonthlyUsd).toBeCloseTo(594.4, DIGITS);
    expect(r.optimisedAfterCommitmentMonthlyUsd).toBeCloseTo(475.52, DIGITS);
    expect(r.savingsBeforeCommitmentMonthlyUsd).toBeCloseTo(3905.6, DIGITS);
    expect(r.savingsAfterCommitmentMonthlyUsd).toBeCloseTo(4024.48, DIGITS);
    expect(leverSum(r)).toBeCloseTo(r.savingsAfterCommitmentMonthlyUsd, DIGITS);
    // Frontier's own caching would have saved 4500 − 3715 = 785; that is not counted.
    expect(l.caching).not.toBeCloseTo(785, 2);
  });

  it("reconciles levers with totals across many inputs", () => {
    const tiers = [
      rate(STRONG, "chat", "strong"),
      rate(BASIC, "chat", "basic"),
      rate(NO_BATCH, "chat", "strong"),
      rate(LONG, "chat", "frontier"),
    ];
    const requirements: QualityRequirement[] = ["must_stay_frontier", "good_enough", "cheapest_that_works"];
    for (const qualityRequirement of requirements) {
      for (const requestsPerMonth of [1, 900, 50_000, 3_000_000]) {
        for (const cacheablePrefixShare of [0, 0.3, 1]) {
          for (const batchableShare of [0, 0.5, 1]) {
            const r = run({ qualityRequirement, requestsPerMonth, cacheablePrefixShare, batchableShare }, tiers);
            const tolerance = 1e-9 * Math.max(1, r.baselineMonthlyUsd);
            expect(Math.abs(leverSum(r) - r.savingsAfterCommitmentMonthlyUsd)).toBeLessThan(tolerance);
            expect(r.savingsBeforeCommitmentMonthlyUsd).toBeGreaterThanOrEqual(-tolerance);
            expect(r.leverSavingsMonthlyUsd.caching).toBeGreaterThanOrEqual(-tolerance);
            expect(r.leverSavingsMonthlyUsd.batch).toBeGreaterThanOrEqual(-tolerance);
            expect(r.leverSavingsMonthlyUsd.downgrade === 0 || r.leverSavingsMonthlyUsd.routing === 0).toBe(true);
          }
        }
      }
    }
  });
});

describe("baseline fallback and options", () => {
  it("keeps the current model when every alternative costs more", () => {
    // Current Basic ($15); Frontier and Strong are rated but pricier.
    const r = run(
      { providerId: BASIC.providerId, modelId: BASIC.modelId, qualityRequirement: "cheapest_that_works" },
      [rate(FRONTIER, "chat", "frontier"), rate(STRONG, "chat", "strong")],
    );
    expect(r.strategy.kind).toBe("stay");
    expect(r.savingsBeforeCommitmentMonthlyUsd).toBe(0);
    expect(r.currentOption.isCurrent).toBe(true);
    expect(r.currentOption.optimisedMonthlyUsd).toBeCloseTo(15, DIGITS);
    expect(r.topOptions.every((o) => o.tradeOff.includes("not cheaper"))).toBe(true);
  });

  it("returns at most three options, cheapest first, plus the current model", () => {
    // Basic $15, NoBatch 10,000×(2000×$1+500×$2)/1M = $30, Strong $90, Long $180.
    const r = run({ qualityRequirement: "cheapest_that_works" }, [
      rate(STRONG, "chat", "basic"),
      rate(BASIC, "chat", "basic"),
      rate(NO_BATCH, "chat", "basic"),
      rate(LONG, "chat", "basic"),
    ]);
    expect(r.topOptions.map((o) => o.modelId)).toEqual([BASIC.modelId, NO_BATCH.modelId, STRONG.modelId]);
    expect(r.topOptions.map((o) => o.optimisedMonthlyUsd)).toEqual([
      expect.closeTo(15, DIGITS),
      expect.closeTo(30, DIGITS),
      expect.closeTo(90, DIGITS),
    ]);
    expect(r.currentOption.modelId).toBe(FRONTIER.modelId);
  });
});

describe("context limits", () => {
  it("excludes alternatives whose context window can't fit the request", () => {
    // 40,500 tokens > Basic's 32,000 window, even though Basic is rated.
    const r = run(
      { avgInputTokens: 40_000, qualityRequirement: "cheapest_that_works" },
      [rate(BASIC, "chat", "basic")],
    );
    expect(r.topOptions).toEqual([]);
    expect(codes(r)).toContain("context-incompatible-models-excluded");
  });

  it("still prices the baseline when the current model's limits look exceeded", () => {
    // Basic, 10,000 × (40,000×$0.5 + 500×$1)/1M = $205
    const r = run({ providerId: BASIC.providerId, modelId: BASIC.modelId, avgInputTokens: 40_000 });
    expect(r.baselineMonthlyUsd).toBeCloseTo(205, DIGITS);
    expect(codes(r)).toContain("current-model-context-exceeded");
  });
});

describe("derived prices", () => {
  it("surfaces the derivation of any derived price used", () => {
    const r = run({ providerId: BASIC.providerId, modelId: BASIC.modelId, batchableShare: 0.5 });
    const warning = r.warnings.find((w) => w.code === "derived-price");
    expect(warning?.message).toContain("0.5 × 0.5 (fixture 50% rule)");
    expect(warning?.message).toContain("fixture-source");
  });
});

describe("report totals and commitment", () => {
  it("keeps commitment separate and annualises both totals", () => {
    // Line 1: Frontier $450; line 2: Basic $15. No tiers → both stay, no levers.
    const report = optimiseWorkload(
      {
        lines: [
          makeLine({ id: "a" }),
          makeLine({ id: "b", providerId: BASIC.providerId, modelId: BASIC.modelId }),
        ],
      },
      FIXTURE_CATALOG,
      [],
    );
    const t = report.totals;
    expect(t.baselineMonthlyUsd).toBeCloseTo(465, DIGITS);
    expect(t.optimisedMonthlyUsd.beforeCommitment).toBeCloseTo(465, DIGITS);
    expect(t.optimisedMonthlyUsd.afterCommitment).toBeCloseTo(372, DIGITS);
    expect(t.savingsMonthlyUsd.beforeCommitment).toBeCloseTo(0, DIGITS);
    expect(t.savingsMonthlyUsd.afterCommitment).toBeCloseTo(93, DIGITS);
    expect(t.savingsAnnualUsd.afterCommitment).toBeCloseTo(1116, DIGITS);
    expect(t.leverSavingsMonthlyUsd.commitment).toBeCloseTo(93, DIGITS);
    expect(report.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(["baseline-assumes-no-levers", "commitment-hypothetical"]),
    );
  });
});

describe("input validation", () => {
  it("rejects non-finite and out-of-range inputs", () => {
    expect(() => run({ requestsPerMonth: Number.POSITIVE_INFINITY })).toThrow(ZodError);
    expect(() => run({ avgInputTokens: Number.NaN })).toThrow(ZodError);
    expect(() => run({ cacheablePrefixShare: 1.5 })).toThrow(ZodError);
    expect(() =>
      optimiseWorkload({ lines: [makeLine()] }, FIXTURE_CATALOG, [], { ...DEFAULT_ASSUMPTIONS, routingShare: 1 }),
    ).toThrow(ZodError);
    expect(() =>
      optimiseWorkload({ lines: [makeLine()] }, FIXTURE_CATALOG, [], {
        ...DEFAULT_ASSUMPTIONS,
        cacheHitRateCap: Number.NaN,
      }),
    ).toThrow(ZodError);
  });

  it("rejects unknown models and duplicate tier entries", () => {
    expect(() => run({ modelId: "not-in-catalogue" })).toThrow(EngineInputError);
    const dup = rate(STRONG, "chat", "strong");
    expect(() => run({}, [dup, dup])).toThrow(ZodError);
  });

  it("handles extreme but valid volumes without losing precision", () => {
    // 1e10 requests × (900,000 × $8 + 1,000 × $40)/1M (long band) = 7.24e10
    const r = run({
      providerId: LONG.providerId,
      modelId: LONG.modelId,
      requestsPerMonth: 10_000_000_000,
      avgInputTokens: 900_000,
      avgOutputTokens: 1_000,
      cacheablePrefixShare: 1,
      batchableShare: 1,
    });
    expect(r.baselineMonthlyUsd / 7.24e10).toBeCloseTo(1, 12);
    expect(Number.isFinite(r.savingsAfterCommitmentMonthlyUsd)).toBe(true);
    expect(r.leverSavingsMonthlyUsd.commitment / (0.2 * 7.24e10)).toBeCloseTo(1, 12);
  });
});
