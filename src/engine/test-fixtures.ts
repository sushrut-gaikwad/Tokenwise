/**
 * SYNTHETIC TEST FIXTURES — NOT REAL PRICES OR RATINGS.
 *
 * Round-number fake models used to check engine arithmetic by hand. Provider ids are real (the
 * engine applies provider-shaped rules), but model ids, prices and tiers are invented for tests
 * and must never be used in the product.
 */
import type { QualityTier, TaskType, WorkloadLine } from "@/domain";
import type { CachePricing, EngineCatalog, EngineModel, Price, QualityTierEntry } from "./types";

const SRC = "fixture-source";

export const price = (usdPerMTok: number): Price => ({ usdPerMTok, provenance: "verified", sourceId: SRC });
export const derivedPrice = (usdPerMTok: number, derivation: string): Price => ({
  usdPerMTok,
  provenance: "derived",
  sourceId: SRC,
  derivation,
});

const explicitCache = (read: number, w5m: number, w1h: number): CachePricing => ({
  read: price(read),
  writes: [
    { ttlMinutes: 5, charge: { type: "price", price: price(w5m) } },
    { ttlMinutes: 60, charge: { type: "price", price: price(w1h) } },
  ],
});

/** Anthropic-shaped frontier model: explicit cache writes, batch × cache stacks at 0.5×. */
export const FRONTIER: EngineModel = {
  providerId: "anthropic",
  modelId: "fixture-frontier",
  displayName: "Fixture Frontier",
  contextWindowTokens: 200_000,
  maxOutputTokens: 8_000,
  minCacheableTokens: { tokens: 1_000, basis: "stated" },
  cacheReliability: "controllable",
  standard: {
    input: price(10),
    output: price(50),
    cache: explicitCache(1, 12.5, 20),
    batch: { input: price(5), output: price(25) },
    batchCache: explicitCache(0.5, 6.25, 10),
  },
  longContext: null,
};

/** Anthropic-shaped mid model. */
export const STRONG: EngineModel = {
  providerId: "anthropic",
  modelId: "fixture-strong",
  displayName: "Fixture Strong",
  contextWindowTokens: 200_000,
  maxOutputTokens: 8_000,
  minCacheableTokens: { tokens: 1_000, basis: "stated" },
  cacheReliability: "controllable",
  standard: {
    input: price(2),
    output: price(10),
    cache: explicitCache(0.2, 2.5, 4),
    batch: { input: price(1), output: price(5) },
    batchCache: explicitCache(0.1, 1.25, 2),
  },
  longContext: null,
};

/** Groq-shaped small model: free writes, 2h TTL, derived batch price, no stacking, small context. */
export const BASIC: EngineModel = {
  providerId: "groq",
  modelId: "fixture-basic",
  displayName: "Fixture Basic",
  contextWindowTokens: 32_000,
  maxOutputTokens: 4_000,
  minCacheableTokens: { tokens: 1_024, basis: "conservative-upper-bound" },
  cacheReliability: "automatic",
  standard: {
    input: price(0.5),
    output: price(1),
    cache: {
      read: price(0.25),
      writes: [{ ttlMinutes: 120, charge: { type: "base-input", basis: "no-charge-stated", sourceId: SRC } }],
    },
    batch: {
      input: derivedPrice(0.25, "0.5 × 0.5 (fixture 50% rule)"),
      output: derivedPrice(0.5, "1 × 0.5 (fixture 50% rule)"),
    },
    batchCache: null,
  },
  longContext: null,
};

/** DeepSeek-shaped model: no batch API, best-effort caching, unstated TTL and write price. */
export const NO_BATCH: EngineModel = {
  providerId: "deepseek",
  modelId: "fixture-nobatch",
  displayName: "Fixture NoBatch",
  contextWindowTokens: 100_000,
  maxOutputTokens: null,
  minCacheableTokens: null,
  cacheReliability: "best-effort",
  standard: {
    input: price(1),
    output: price(2),
    cache: {
      read: price(0.1),
      writes: [{ ttlMinutes: null, charge: { type: "base-input", basis: "not-stated", sourceId: SRC } }],
    },
    batch: null,
    batchCache: null,
  },
  longContext: null,
};

/** OpenAI-shaped model with a long-context band that has no cache or batch prices. */
export const LONG: EngineModel = {
  providerId: "openai",
  modelId: "fixture-long",
  displayName: "Fixture Long",
  contextWindowTokens: 1_000_000,
  maxOutputTokens: 100_000,
  minCacheableTokens: { tokens: 1_024, basis: "stated" },
  cacheReliability: "automatic",
  standard: {
    input: price(4),
    output: price(20),
    cache: { read: price(0.4), writes: [{ ttlMinutes: 30, charge: { type: "price", price: price(5) } }] },
    batch: { input: price(2), output: price(10) },
    batchCache: null,
  },
  longContext: {
    aboveInputTokens: 100_000,
    sourceId: SRC,
    band: { input: price(8), output: price(40), cache: null, batch: null, batchCache: null },
  },
};

export const FIXTURE_CATALOG: EngineCatalog = {
  version: "fixture",
  models: [FRONTIER, STRONG, BASIC, NO_BATCH, LONG],
};

export function rate(
  model: EngineModel,
  taskType: TaskType,
  tier: QualityTier,
  basis: QualityTierEntry["basis"] = "benchmark",
): QualityTierEntry {
  return {
    providerId: model.providerId,
    modelId: model.modelId,
    taskType,
    tier,
    basis,
    sourceUrls: ["https://example.test/synthetic-fixture-rating"],
  };
}

export function makeLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    id: "line-1",
    providerId: FRONTIER.providerId,
    modelId: FRONTIER.modelId,
    requestsPerMonth: 10_000,
    avgInputTokens: 2_000,
    avgOutputTokens: 500,
    taskType: "chat",
    qualityRequirement: "good_enough",
    cacheablePrefixShare: 0,
    batchableShare: 0,
    ...overrides,
  };
}
