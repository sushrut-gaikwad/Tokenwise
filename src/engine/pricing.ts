import type { WorkloadLine } from "@/domain";
import {
  TOKENS_PER_PRICE_UNIT,
  type CachePricing,
  type CacheWriteOption,
  type EngineAssumptions,
  type EngineModel,
  type Price,
  type PriceBand,
} from "./types";
import type { EngineWarning } from "./warnings";

/**
 * Per-model, per-traffic-segment cost math. Pure functions; all money in USD per month, full
 * precision. See ARCHITECTURE.md ("Cost engine") for the formulas.
 */

export type LineShape = Pick<
  WorkloadLine,
  "requestsPerMonth" | "avgInputTokens" | "avgOutputTokens" | "cacheablePrefixShare" | "batchableShare"
>;

const MINUTES_PER_DAY = 24 * 60;

/** USD for `tokens` at `price` (USD per 1M tokens). */
function usd(tokens: number, price: Price): number {
  return (tokens * price.usdPerMTok) / TOKENS_PER_PRICE_UNIT;
}

export function fitsContext(model: EngineModel, inputTokens: number, outputTokens: number): boolean {
  if (inputTokens + outputTokens > model.contextWindowTokens) return false;
  return model.maxOutputTokens === null || outputTokens <= model.maxOutputTokens;
}

/** Providers that bill the whole request at a higher band when input exceeds a threshold. */
export function selectBand(
  model: EngineModel,
  inputTokens: number,
): { band: PriceBand; isLongContext: boolean } {
  if (model.longContext && inputTokens > model.longContext.aboveInputTokens) {
    return { band: model.longContext.band, isLongContext: true };
  }
  return { band: model.standard, isLongContext: false };
}

/**
 * Estimated share of cacheable-prefix reads that hit the cache.
 *
 * Assumes requests are spread evenly over the month and share one prefix: the first request in
 * each cache lifetime writes, the rest read. h = clamp(1 − W / r, 0, cap), where W is the number
 * of cache lifetimes per month and r the requests sent to this model on this line.
 */
export function estimateCacheHitRate(
  requests: number,
  ttlMinutes: number,
  assumptions: Pick<EngineAssumptions, "daysPerMonth" | "cacheHitRateCap">,
): number {
  if (requests <= 0) return 0;
  const windowsPerMonth = (assumptions.daysPerMonth * MINUTES_PER_DAY) / ttlMinutes;
  const raw = 1 - windowsPerMonth / requests;
  return Math.min(assumptions.cacheHitRateCap, Math.max(0, raw));
}

export interface CacheQuote {
  /** Cost of one request (input + output) with caching. */
  perRequestUsd: number;
  ttlMinutes: number;
  ttlAssumed: boolean;
  hitRate: number;
  write: CacheWriteOption;
  pricesUsed: Price[];
}

/**
 * Cheapest cache lifetime for one request:
 * cost = [P·(h·read + (1−h)·write) + (I−P)·input + O·output] / 1M.
 * `baseInput` is the uncached input price in force (standard or batch); a write billed as
 * "base input" costs that price.
 */
export function quoteCachedRequest(
  cache: CachePricing,
  baseInput: Price,
  output: Price,
  shape: Pick<LineShape, "avgInputTokens" | "avgOutputTokens">,
  prefixTokens: number,
  requests: number,
  assumptions: EngineAssumptions,
): CacheQuote {
  let best: CacheQuote | null = null;
  for (const write of cache.writes) {
    const ttlAssumed = write.ttlMinutes === null;
    const ttlMinutes = write.ttlMinutes ?? assumptions.assumedCacheTtlMinutes;
    const hitRate = estimateCacheHitRate(requests, ttlMinutes, assumptions);
    const writePrice = write.charge.type === "price" ? write.charge.price : baseInput;
    const perRequestUsd =
      prefixTokens * hitRate * (cache.read.usdPerMTok / TOKENS_PER_PRICE_UNIT) +
      prefixTokens * (1 - hitRate) * (writePrice.usdPerMTok / TOKENS_PER_PRICE_UNIT) +
      usd(shape.avgInputTokens - prefixTokens, baseInput) +
      usd(shape.avgOutputTokens, output);
    if (best === null || perRequestUsd < best.perRequestUsd) {
      best = {
        perRequestUsd,
        ttlMinutes,
        ttlAssumed,
        hitRate,
        write,
        pricesUsed: [baseInput, output, cache.read, writePrice],
      };
    }
  }
  // `writes` is validated non-empty, so `best` is always set.
  if (best === null) throw new Error("Cache pricing has no write options");
  return best;
}

export type BatchSegmentMode = "realtime" | "batch" | "batch-with-cache";

export interface AllocationResult {
  model: EngineModel;
  /** Share of the line's requests sent to this model. */
  share: number;
  requests: number;
  isLongContext: boolean;
  /** Step 1: every request at the band's standard input/output price. */
  listCostUsd: number;
  /** Step 2: after prompt caching on all requests (real-time prices). */
  cachedCostUsd: number;
  /** Step 3: after batch pricing on the batchable share. */
  finalCostUsd: number;
  /** Caching applied to real-time requests, if any. */
  caching: Omit<CacheQuote, "pricesUsed" | "perRequestUsd"> | null;
  /** How the batchable requests are billed. */
  batchMode: BatchSegmentMode;
  pricesUsed: Price[];
  notes: EngineWarning[];
}

/**
 * Prices one model's share of a workload line through the three in-strategy steps:
 * list price → prompt caching → batch. Each step can only lower cost (the engine falls back to
 * the previous step's price when a lever would not pay off), so lever savings are never negative.
 *
 * Batch × caching overlap: the batchable requests take the cheapest of
 *   (a) real-time with caching (cache-only), (b) batch without caching, and
 *   (c) batch with caching — only when the provider documents that the two combine.
 * Incompatible discounts are therefore never added.
 */
export function priceAllocation(
  model: EngineModel,
  share: number,
  shape: LineShape,
  assumptions: EngineAssumptions,
): AllocationResult {
  const I = shape.avgInputTokens;
  const O = shape.avgOutputTokens;
  const b = shape.batchableShare;
  const requests = shape.requestsPerMonth * share;
  const { band, isLongContext } = selectBand(model, I);
  const notes: EngineWarning[] = [];
  const name = model.displayName;

  if (isLongContext && model.longContext) {
    notes.push({
      code: "long-context-band",
      message: `${name} bills requests over ${model.longContext.aboveInputTokens.toLocaleString("en-US")} input tokens at its higher long-context rates; your average input is above that, so the whole request is priced at those rates.`,
    });
  }

  const plainPerRequest = usd(I, band.input) + usd(O, band.output);
  const plainPrices = [band.input, band.output];

  // --- Step 2: prompt caching ---------------------------------------------------------------
  const prefixTokens = shape.cacheablePrefixShare * I;
  let cacheable = prefixTokens > 0 && band.cache !== null;
  if (prefixTokens > 0 && band.cache === null && isLongContext) {
    notes.push({
      code: "lever-unavailable-long-context",
      message: `Prompt caching is not modelled for ${name} in its long-context band: the catalogue has no complete cache prices for that band.`,
    });
  }
  if (cacheable && model.minCacheableTokens && prefixTokens < model.minCacheableTokens.tokens) {
    cacheable = false;
    notes.push({
      code:
        model.minCacheableTokens.basis === "stated" ? "cache-below-minimum" : "cache-minimum-conservative",
      message:
        model.minCacheableTokens.basis === "stated"
          ? `The repeated prefix (about ${Math.round(prefixTokens)} tokens) is below ${name}'s minimum cacheable length of ${model.minCacheableTokens.tokens} tokens, so no caching savings are counted.`
          : `The repeated prefix (about ${Math.round(prefixTokens)} tokens) is below ${model.minCacheableTokens.tokens} tokens, the top of the provider's published minimum range; caching may still work for ${name}, but no savings are counted.`,
    });
  }

  let realtime: CacheQuote | null = null;
  if (cacheable && band.cache) {
    const quote = quoteCachedRequest(band.cache, band.input, band.output, shape, prefixTokens, requests, assumptions);
    if (quote.perRequestUsd < plainPerRequest) {
      realtime = quote;
    } else {
      notes.push({
        code: "cache-not-cost-effective",
        message: `With this request volume, cache writes on ${name} would cost at least as much as they save, so caching is not applied.`,
      });
    }
  }
  const realtimePerRequest = realtime?.perRequestUsd ?? plainPerRequest;
  const realtimePrices = realtime?.pricesUsed ?? plainPrices;

  if (realtime) {
    if (model.cacheReliability === "best-effort") {
      notes.push({
        code: "cache-best-effort",
        message: `${name}'s provider describes caching as best-effort with no guaranteed hits; the caching saving is an estimate.`,
      });
    }
    if (realtime.ttlAssumed) {
      notes.push({
        code: "cache-ttl-assumed",
        message: `${name}'s provider doesn't state a cache lifetime; a ${assumptions.assumedCacheTtlMinutes}-minute lifetime is assumed for the hit-rate estimate.`,
      });
    }
    if (realtime.write.charge.type === "base-input" && realtime.write.charge.basis === "not-stated") {
      notes.push({
        code: "cache-write-price-not-stated",
        message: `${name}'s provider doesn't state a cache-write price; cache misses are assumed to cost the normal input price.`,
      });
    }
  }

  // --- Step 3: batch --------------------------------------------------------------------------
  let batchMode: BatchSegmentMode = "realtime";
  let batchPerRequest = realtimePerRequest;
  let batchPrices = realtimePrices;

  if (b > 0) {
    if (band.batch) {
      const batchOnly = usd(I, band.batch.input) + usd(O, band.batch.output);
      if (batchOnly < batchPerRequest) {
        batchMode = "batch";
        batchPerRequest = batchOnly;
        batchPrices = [band.batch.input, band.batch.output];
      }
      if (cacheable && band.batchCache) {
        const stacked = quoteCachedRequest(
          band.batchCache, band.batch.input, band.batch.output, shape, prefixTokens, requests, assumptions,
        );
        if (stacked.perRequestUsd < batchPerRequest) {
          batchMode = "batch-with-cache";
          batchPerRequest = stacked.perRequestUsd;
          batchPrices = stacked.pricesUsed;
        }
      } else if (cacheable && band.cache && !band.batchCache) {
        notes.push({
          code: "batch-cache-not-stacked",
          message: `${name}'s provider does not document that batch and caching discounts combine, so batched requests get one or the other (whichever is cheaper), never both.`,
        });
      }
    } else {
      notes.push(
        isLongContext
          ? {
              code: "lever-unavailable-long-context",
              message: `Batch pricing is not modelled for ${name} in its long-context band: the catalogue has no batch price for that band.`,
            }
          : {
              code: "batch-unavailable",
              message: `${name} has no batch API, so no batch savings are counted.`,
            },
      );
    }
  }

  const listCostUsd = requests * plainPerRequest;
  const cachedCostUsd = requests * realtimePerRequest;
  const finalCostUsd = requests * ((1 - b) * realtimePerRequest + b * batchPerRequest);

  const pricesUsed = b < 1 ? [...realtimePrices] : [];
  if (b > 0) pricesUsed.push(...batchPrices);

  return {
    model,
    share,
    requests,
    isLongContext,
    listCostUsd,
    cachedCostUsd,
    finalCostUsd,
    caching: realtime
      ? { ttlMinutes: realtime.ttlMinutes, ttlAssumed: realtime.ttlAssumed, hitRate: realtime.hitRate, write: realtime.write }
      : null,
    batchMode,
    pricesUsed,
    notes,
  };
}
