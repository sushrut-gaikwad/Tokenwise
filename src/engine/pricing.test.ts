import { describe, expect, it } from "vitest";
import { estimateCacheHitRate, fitsContext, priceAllocation } from "./pricing";
import { BASIC, FRONTIER, LONG, NO_BATCH, makeLine } from "./test-fixtures";
import { DEFAULT_ASSUMPTIONS } from "./types";

const A = DEFAULT_ASSUMPTIONS;
const DIGITS = 9; // toBeCloseTo precision for USD amounts

const codes = (notes: { code: string }[]) => notes.map((n) => n.code);

describe("estimateCacheHitRate", () => {
  it("counts one write per cache lifetime and applies the cap", () => {
    // 30 days × 1440 min / 5 min = 8640 lifetimes per month.
    expect(estimateCacheHitRate(10_000, 5, A)).toBeCloseTo(1 - 8640 / 10_000, 12); // 0.136
    expect(estimateCacheHitRate(100_000, 5, A)).toBe(0.9); // 0.9136 capped at 0.9
    expect(estimateCacheHitRate(5_000, 5, A)).toBe(0); // fewer requests than lifetimes
    expect(estimateCacheHitRate(0, 5, A)).toBe(0);
  });

  it("respects a configurable cap", () => {
    expect(estimateCacheHitRate(1_000_000, 5, { ...A, cacheHitRateCap: 0.5 })).toBe(0.5);
  });
});

describe("priceAllocation: list price", () => {
  it("prices input and output tokens per 1M", () => {
    // 2000 × $10/1M + 500 × $50/1M = $0.045 per request × 10,000 = $450
    const r = priceAllocation(FRONTIER, 1, makeLine(), A);
    expect(r.listCostUsd).toBeCloseTo(450, DIGITS);
    expect(r.finalCostUsd).toBeCloseTo(450, DIGITS);
  });
});

describe("priceAllocation: prompt caching", () => {
  it("charges cache writes and picks the cheapest lifetime", () => {
    // P = 1000 prefix tokens, 10,000 requests.
    // 5m: h = 0.136 → 1000×(0.136×1 + 0.864×12.5)/1M + 1000×10/1M + 500×50/1M = 0.045936 (> list)
    // 1h: h = min(0.9, 1 − 720/10000) = 0.9 → 1000×(0.9×1 + 0.1×20)/1M + 0.01 + 0.025 = 0.0379
    const r = priceAllocation(FRONTIER, 1, makeLine({ cacheablePrefixShare: 0.5 }), A);
    expect(r.caching?.ttlMinutes).toBe(60);
    expect(r.caching?.hitRate).toBe(0.9);
    expect(r.cachedCostUsd).toBeCloseTo(379, DIGITS);
  });

  it("skips caching when write costs outweigh hits", () => {
    // 1,000 requests: 5m h = 0 → input 0.0225 > 0.02; 1h h = 0.28 → 0.02468 > 0.02.
    const r = priceAllocation(FRONTIER, 1, makeLine({ requestsPerMonth: 1_000, cacheablePrefixShare: 0.5 }), A);
    expect(r.caching).toBeNull();
    expect(r.cachedCostUsd).toBeCloseTo(r.listCostUsd, DIGITS);
    expect(codes(r.notes)).toContain("cache-not-cost-effective");
  });

  it("does not cache a prefix below the provider minimum", () => {
    // 1500 × 0.5 = 750 tokens < 1000 minimum
    const r = priceAllocation(FRONTIER, 1, makeLine({ avgInputTokens: 1_500, cacheablePrefixShare: 0.5 }), A);
    expect(r.caching).toBeNull();
    expect(codes(r.notes)).toContain("cache-below-minimum");
  });

  it("flags a conservative minimum rather than a stated one", () => {
    // 2000 × 0.5 = 1000 < 1024 (top of the published range)
    const r = priceAllocation(BASIC, 1, makeLine({ cacheablePrefixShare: 0.5 }), A);
    expect(r.caching).toBeNull();
    expect(codes(r.notes)).toContain("cache-minimum-conservative");
  });

  it("uses the assumed lifetime and flags best-effort caching when the provider states none", () => {
    // 100,000 requests, assumed 5m → h = 0.9; misses billed at input ($1).
    // input: 1000×(0.9×0.1 + 0.1×1)/1M + 1000×1/1M = 0.00019 + 0.001 = 0.00119; output 500×2/1M = 0.001
    const r = priceAllocation(NO_BATCH, 1, makeLine({ requestsPerMonth: 100_000, cacheablePrefixShare: 0.5 }), A);
    expect(r.caching?.ttlAssumed).toBe(true);
    expect(r.cachedCostUsd).toBeCloseTo(100_000 * 0.00219, DIGITS);
    expect(codes(r.notes)).toEqual(
      expect.arrayContaining(["cache-best-effort", "cache-ttl-assumed", "cache-write-price-not-stated"]),
    );
  });
});

describe("priceAllocation: batch and caching overlap", () => {
  it("stacks batch and caching where the provider documents it (Anthropic-shaped)", () => {
    // 100,000 req, P = 1000, b = 0.4.
    // Real-time cached (5m, h = 0.9): 1000×(0.9 + 0.1×12.5)/1M + 0.01 + 0.025 = 0.03715
    // Batch + cache (5m, h = 0.9): 1000×(0.9×0.5 + 0.1×6.25)/1M + 1000×5/1M + 500×25/1M = 0.018575
    // Final: 100,000 × (0.6 × 0.03715 + 0.4 × 0.018575) = 2972
    const r = priceAllocation(
      FRONTIER,
      1,
      makeLine({ requestsPerMonth: 100_000, cacheablePrefixShare: 0.5, batchableShare: 0.4 }),
      A,
    );
    expect(r.listCostUsd).toBeCloseTo(4500, DIGITS);
    expect(r.cachedCostUsd).toBeCloseTo(3715, DIGITS);
    expect(r.batchMode).toBe("batch-with-cache");
    expect(r.finalCostUsd).toBeCloseTo(2972, DIGITS);
  });

  it("never combines discounts the provider says don't stack (Groq-shaped)", () => {
    // 100,000 req, P = 1200 (≥ 1024), b = 0.5, 2h TTL → h = 0.9, free writes at $0.5.
    // Cached: 1200×(0.9×0.25 + 0.1×0.5)/1M + 800×0.5/1M + 500×1/1M = 0.00123
    // Batch only: 2000×0.25/1M + 500×0.5/1M = 0.00075 (cheaper than cache-only)
    // Final: 100,000 × (0.5×0.00123 + 0.5×0.00075) = 99
    const r = priceAllocation(
      BASIC,
      1,
      makeLine({ requestsPerMonth: 100_000, cacheablePrefixShare: 0.6, batchableShare: 0.5 }),
      A,
    );
    expect(r.cachedCostUsd).toBeCloseTo(123, DIGITS);
    expect(r.batchMode).toBe("batch");
    expect(r.finalCostUsd).toBeCloseTo(99, DIGITS);
    expect(codes(r.notes)).toContain("batch-cache-not-stacked");
    // A stacked price would have been 1200×(0.9×0.125+0.1×0.25)/1M + 800×0.25/1M + 0.00025 = 0.000615
    expect(r.finalCostUsd).toBeGreaterThan(100_000 * (0.5 * 0.00123 + 0.5 * 0.000615));
  });

  it("counts no batch savings when the provider has no batch API", () => {
    const r = priceAllocation(NO_BATCH, 1, makeLine({ batchableShare: 0.5 }), A);
    expect(r.finalCostUsd).toBeCloseTo(r.listCostUsd, DIGITS);
    expect(codes(r.notes)).toContain("batch-unavailable");
  });

  it("never lets a lever raise cost", () => {
    const r = priceAllocation(
      FRONTIER,
      1,
      makeLine({ requestsPerMonth: 500, cacheablePrefixShare: 1, batchableShare: 1 }),
      A,
    );
    expect(r.cachedCostUsd).toBeLessThanOrEqual(r.listCostUsd);
    expect(r.finalCostUsd).toBeLessThanOrEqual(r.cachedCostUsd);
  });
});

describe("priceAllocation: long-context pricing", () => {
  it("bills the whole request at the long band above the threshold", () => {
    // 150,000 × $8/1M + 1,000 × $40/1M = 1.24 per request × 100 = 124
    const r = priceAllocation(
      LONG,
      1,
      makeLine({ requestsPerMonth: 100, avgInputTokens: 150_000, avgOutputTokens: 1_000, cacheablePrefixShare: 0.5, batchableShare: 0.5 }),
      A,
    );
    expect(r.isLongContext).toBe(true);
    expect(r.listCostUsd).toBeCloseTo(124, DIGITS);
    // Long band has no cache or batch prices: neither lever is modelled.
    expect(r.finalCostUsd).toBeCloseTo(124, DIGITS);
    expect(codes(r.notes)).toEqual(expect.arrayContaining(["long-context-band", "lever-unavailable-long-context"]));
  });

  it("uses the standard band at exactly the threshold", () => {
    // 100,000 × $4/1M + 1,000 × $20/1M = 0.42 per request × 100 = 42
    const r = priceAllocation(LONG, 1, makeLine({ requestsPerMonth: 100, avgInputTokens: 100_000, avgOutputTokens: 1_000 }), A);
    expect(r.isLongContext).toBe(false);
    expect(r.listCostUsd).toBeCloseTo(42, DIGITS);
  });
});

describe("fitsContext", () => {
  it("rejects requests over the context window or output limit", () => {
    expect(fitsContext(BASIC, 30_000, 2_000)).toBe(true); // exactly 32,000
    expect(fitsContext(BASIC, 30_001, 2_000)).toBe(false);
    expect(fitsContext(BASIC, 1_000, 4_001)).toBe(false); // over max output
    expect(fitsContext(NO_BATCH, 1_000, 90_000)).toBe(true); // output limit not stated
  });
});
