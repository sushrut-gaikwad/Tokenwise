import { z } from "zod";
import type { ProviderId } from "@/domain";
import {
  EngineCatalogSchema,
  type CachePricing,
  type CacheWriteOption,
  type EngineCatalog,
  type EngineModel,
  type Price,
  type PriceBand,
} from "./types";

/**
 * Normalises `src/data/pricing-catalog.json` into the engine's `EngineCatalog`.
 *
 * Provider rules are encoded per provider, never generalised. Each rule cites the catalogue
 * source id it comes from. Where the catalogue (and the official page it cites) does not state
 * that batch and caching combine, `batchCache` is `null` and the engine will not stack them.
 *
 * Rules (verified against the official pages on 2026-12-17; see ARCHITECTURE.md):
 * - Anthropic: cache multipliers stack with the 50% Batch discount (anthropic-pricing), so batch
 *   cache prices = cache prices × 0.5 (derived). Haiku 5.5 has a >100k-token price band.
 * - OpenAI: 30m / 12h write prices (total rates). Batch × cache: the catalogue records no batch
 *   cache-write prices for these models, so not stacked (conservative). >272k input → long band;
 *   the long band has no cache-write or batch prices in the catalogue, so neither is modelled there.
 * - Google: implicit caching, write charge not stated; batch prints its own cached-input price and
 *   batch jobs use implicit caching with no write charge (google-caching), so batch × cache stacks.
 * - Mistral: write charge not stated; Small/Ministral cache reads derived from the 10% rule;
 *   batch prices derived from the 50% rule; batch × cache not stated → not stacked.
 * - DeepSeek: no batch API; no write charge described; peak prices used.
 * - Groq: no write charge; 2-hour idle expiry; batch derived from the 50% rule; the docs state
 *   batch does not stack with caching. Minimum cacheable size: per-model values not published,
 *   so the top of the stated 128–1024 range is used (conservative).
 */

const num = z.number().finite().nonnegative();
const optionalNum = num.nullable().optional();

const RawPairSchema = z.object({ inputPerMTok: num, outputPerMTok: num });

const RawModelSchema = z.object({
  modelId: z.string(),
  displayName: z.string(),
  contextWindowTokens: z.int().positive(),
  maxOutputTokens: z.int().positive().nullable(),
  standard: z.object({ inputPerMTok: num, outputPerMTok: num, source: z.string() }),
  cache: z
    .object({
      readPerMTok: optionalNum,
      derivedReadPerMTok: optionalNum,
      writePerMTok: optionalNum,
      write5mPerMTok: optionalNum,
      write1hPerMTok: optionalNum,
      write30mPerMTok: optionalNum,
      write12hPerMTok: optionalNum,
      source: z.string(),
    })
    .nullable(),
  batch: z
    .object({
      inputPerMTok: optionalNum,
      outputPerMTok: optionalNum,
      cachedInputPerMTok: optionalNum,
      derivedIf50Percent: RawPairSchema.optional(),
      source: z.string(),
    })
    .nullable(),
  longContext: z
    .object({
      aboveInputTokens: z.int().positive(),
      inputPerMTok: num,
      outputPerMTok: num,
      cachedInputPerMTok: optionalNum,
      cacheReadPerMTok: optionalNum,
      cacheWrite5mPerMTok: optionalNum,
      cacheWrite1hPerMTok: optionalNum,
      batchInputPerMTok: optionalNum,
      batchOutputPerMTok: optionalNum,
      source: z.string(),
    })
    .nullable(),
});
type RawModel = z.infer<typeof RawModelSchema>;

const RawCatalogSchema = z.object({
  catalogVersion: z.string(),
  sources: z.record(z.string(), z.object({ url: z.url() })),
  providers: z.array(
    z.object({
      providerId: z.string(),
      levers: z.object({
        promptCaching: z.object({ minCacheableTokens: z.int().nonnegative().nullable() }),
      }),
      models: z.array(RawModelSchema),
    }),
  ),
});

class CatalogAdapterError extends Error {
  override name = "CatalogAdapterError";
}

function verified(usdPerMTok: number, sourceId: string): Price {
  return { usdPerMTok, provenance: "verified", sourceId };
}

function derived(usdPerMTok: number, sourceId: string, derivation: string): Price {
  return { usdPerMTok, provenance: "derived", sourceId, derivation };
}

function required(value: number | null | undefined, what: string, model: RawModel): number {
  if (value === null || value === undefined) {
    throw new CatalogAdapterError(`${model.modelId}: missing ${what}`);
  }
  return value;
}

/** Scales a cache price by a provider-stated multiplier (used for Anthropic batch × cache). */
function scaled(price: Price, factor: number, sourceId: string, rule: string): Price {
  return derived(price.usdPerMTok * factor, sourceId, `${price.usdPerMTok} × ${factor} (${rule})`);
}

function scaleCache(cache: CachePricing, factor: number, sourceId: string, rule: string): CachePricing {
  return {
    read: scaled(cache.read, factor, sourceId, rule),
    writes: cache.writes.map(
      (write): CacheWriteOption =>
        write.charge.type === "price"
          ? { ...write, charge: { type: "price", price: scaled(write.charge.price, factor, sourceId, rule) } }
          : write,
    ),
  };
}

function standardInputOutput(model: RawModel) {
  return {
    input: verified(model.standard.inputPerMTok, model.standard.source),
    output: verified(model.standard.outputPerMTok, model.standard.source),
  };
}

function verifiedBatch(model: RawModel): PriceBand["batch"] {
  const batch = model.batch;
  if (!batch) return null;
  return {
    input: verified(required(batch.inputPerMTok, "batch input price", model), batch.source),
    output: verified(required(batch.outputPerMTok, "batch output price", model), batch.source),
  };
}

function derivedHalfBatch(model: RawModel, sourceId: string): PriceBand["batch"] {
  const half = model.batch?.derivedIf50Percent;
  if (!half) return null;
  const rule = "provider-stated 50% batch discount on the standard price";
  return {
    input: derived(half.inputPerMTok, sourceId, `${model.standard.inputPerMTok} × 0.5 (${rule})`),
    output: derived(half.outputPerMTok, sourceId, `${model.standard.outputPerMTok} × 0.5 (${rule})`),
  };
}

// --- Per-provider builders -------------------------------------------------------------------

function buildAnthropic(model: RawModel, min: number | null): EngineModel {
  const cacheRaw = model.cache;
  if (!cacheRaw) throw new CatalogAdapterError(`${model.modelId}: missing cache prices`);
  const cache: CachePricing = {
    read: verified(required(cacheRaw.readPerMTok, "cache read", model), cacheRaw.source),
    writes: [
      { ttlMinutes: 5, charge: { type: "price", price: verified(required(cacheRaw.write5mPerMTok, "5m write", model), cacheRaw.source) } },
      { ttlMinutes: 60, charge: { type: "price", price: verified(required(cacheRaw.write1hPerMTok, "1h write", model), cacheRaw.source) } },
    ],
  };
  const stackRule = "Anthropic: cache multipliers stack with the 50% Batch API discount";
  const standard: PriceBand = {
    ...standardInputOutput(model),
    cache,
    batch: verifiedBatch(model),
    batchCache: scaleCache(cache, 0.5, "anthropic-pricing", stackRule),
  };

  let longContext: EngineModel["longContext"] = null;
  const long = model.longContext;
  if (long) {
    const longCache: CachePricing = {
      read: verified(required(long.cacheReadPerMTok, "long cache read", model), long.source),
      writes: [
        { ttlMinutes: 5, charge: { type: "price", price: verified(required(long.cacheWrite5mPerMTok, "long 5m write", model), long.source) } },
        { ttlMinutes: 60, charge: { type: "price", price: verified(required(long.cacheWrite1hPerMTok, "long 1h write", model), long.source) } },
      ],
    };
    longContext = {
      aboveInputTokens: long.aboveInputTokens,
      sourceId: long.source,
      band: {
        input: verified(long.inputPerMTok, long.source),
        output: verified(long.outputPerMTok, long.source),
        cache: longCache,
        batch: {
          input: verified(required(long.batchInputPerMTok, "long batch input", model), long.source),
          output: verified(required(long.batchOutputPerMTok, "long batch output", model), long.source),
        },
        batchCache: scaleCache(longCache, 0.5, "anthropic-pricing", stackRule),
      },
    };
  }

  return base(model, "anthropic", {
    minCacheableTokens: min === null ? null : { tokens: min, basis: "stated" },
    cacheReliability: "controllable",
    standard,
    longContext,
  });
}

function buildOpenAI(model: RawModel, min: number | null): EngineModel {
  const cacheRaw = model.cache;
  if (!cacheRaw) throw new CatalogAdapterError(`${model.modelId}: missing cache prices`);
  const writes: CacheWriteOption[] = [
    { ttlMinutes: 30, charge: { type: "price", price: verified(required(cacheRaw.write30mPerMTok, "30m write", model), cacheRaw.source) } },
  ];
  if (cacheRaw.write12hPerMTok !== null && cacheRaw.write12hPerMTok !== undefined) {
    writes.push({
      ttlMinutes: 720,
      charge: { type: "price", price: verified(cacheRaw.write12hPerMTok, cacheRaw.source) },
    });
  }
  const standard: PriceBand = {
    ...standardInputOutput(model),
    cache: { read: verified(required(cacheRaw.readPerMTok, "cache read", model), cacheRaw.source), writes },
    batch: verifiedBatch(model),
    // Catalogue has no batch cache-write prices for these models → do not stack (conservative).
    batchCache: null,
  };

  let longContext: EngineModel["longContext"] = null;
  const long = model.longContext;
  if (long) {
    longContext = {
      aboveInputTokens: long.aboveInputTokens,
      sourceId: long.source,
      band: {
        input: verified(long.inputPerMTok, long.source),
        output: verified(long.outputPerMTok, long.source),
        // Long-band cache-write prices are not in the catalogue → caching not modelled.
        cache: null,
        // Long-band batch prices are not in the catalogue → batch not modelled.
        batch: null,
        batchCache: null,
      },
    };
  }

  return base(model, "openai", {
    minCacheableTokens: min === null ? null : { tokens: min, basis: "stated" },
    cacheReliability: "automatic",
    standard,
    longContext,
  });
}

function buildGoogle(model: RawModel, min: number | null): EngineModel {
  const cacheRaw = model.cache;
  const batchRaw = model.batch;
  if (!cacheRaw) throw new CatalogAdapterError(`${model.modelId}: missing cache prices`);
  const batch = verifiedBatch(model);
  const standard: PriceBand = {
    ...standardInputOutput(model),
    cache: {
      read: verified(required(cacheRaw.readPerMTok, "cache read", model), cacheRaw.source),
      writes: [
        { ttlMinutes: null, charge: { type: "base-input", basis: "not-stated", sourceId: "google-caching" } },
      ],
    },
    batch,
    batchCache:
      batch && batchRaw && batchRaw.cachedInputPerMTok !== null && batchRaw.cachedInputPerMTok !== undefined
        ? {
            read: verified(batchRaw.cachedInputPerMTok, batchRaw.source),
            writes: [
              { ttlMinutes: null, charge: { type: "base-input", basis: "no-charge-stated", sourceId: "google-caching" } },
            ],
          }
        : null,
  };
  return base(model, "google", {
    minCacheableTokens: min === null ? null : { tokens: min, basis: "stated" },
    cacheReliability: "best-effort",
    standard,
    longContext: null,
  });
}

function buildMistral(model: RawModel, min: number | null): EngineModel {
  const cacheRaw = model.cache;
  if (!cacheRaw) throw new CatalogAdapterError(`${model.modelId}: missing cache prices`);
  let read: Price;
  if (cacheRaw.readPerMTok !== null && cacheRaw.readPerMTok !== undefined) {
    read = verified(cacheRaw.readPerMTok, cacheRaw.source);
  } else {
    read = derived(
      required(cacheRaw.derivedReadPerMTok, "derived cache read", model),
      "mistral-prompt-caching",
      `${model.standard.inputPerMTok} × 0.1 (Mistral: cached tokens billed at 10% of standard input)`,
    );
  }
  const standard: PriceBand = {
    ...standardInputOutput(model),
    cache: {
      read,
      writes: [
        { ttlMinutes: null, charge: { type: "base-input", basis: "not-stated", sourceId: "mistral-prompt-caching" } },
      ],
    },
    batch: derivedHalfBatch(model, "mistral-batch"),
    batchCache: null, // Compatibility not stated → never stacked.
  };
  return base(model, "mistral", {
    minCacheableTokens: min === null ? null : { tokens: min, basis: "stated" },
    cacheReliability: "best-effort",
    standard,
    longContext: null,
  });
}

function buildDeepSeek(model: RawModel, min: number | null): EngineModel {
  const cacheRaw = model.cache;
  if (!cacheRaw) throw new CatalogAdapterError(`${model.modelId}: missing cache prices`);
  const standard: PriceBand = {
    ...standardInputOutput(model),
    cache: {
      read: verified(required(cacheRaw.readPerMTok, "cache read", model), cacheRaw.source),
      writes: [
        { ttlMinutes: null, charge: { type: "base-input", basis: "not-stated", sourceId: "deepseek-kv-cache" } },
      ],
    },
    batch: null, // No batch API.
    batchCache: null,
  };
  return base(model, "deepseek", {
    minCacheableTokens: min === null ? null : { tokens: min, basis: "stated" },
    cacheReliability: "best-effort",
    standard,
    longContext: null,
  });
}

/** Top of Groq's stated 128–1024 token range; per-model values are not published. */
const GROQ_MIN_CACHEABLE_UPPER_BOUND = 1024;

function buildGroq(model: RawModel, min: number | null): EngineModel {
  const cacheRaw = model.cache;
  if (!cacheRaw) throw new CatalogAdapterError(`${model.modelId}: missing cache prices`);
  const standard: PriceBand = {
    ...standardInputOutput(model),
    cache: {
      read: verified(required(cacheRaw.readPerMTok, "cache read", model), cacheRaw.source),
      writes: [
        // "All cached data automatically expires after 2 hours without use." (groq-prompt-caching)
        { ttlMinutes: 120, charge: { type: "base-input", basis: "no-charge-stated", sourceId: "groq-prompt-caching" } },
      ],
    },
    batch: derivedHalfBatch(model, "groq-batch"),
    batchCache: null, // "The batch discount does not stack with prompt caching discounts." (groq-batch)
  };
  return base(model, "groq", {
    minCacheableTokens:
      min === null
        ? { tokens: GROQ_MIN_CACHEABLE_UPPER_BOUND, basis: "conservative-upper-bound" }
        : { tokens: min, basis: "stated" },
    cacheReliability: "automatic",
    standard,
    longContext: null,
  });
}

function base(
  model: RawModel,
  providerId: ProviderId,
  rest: Pick<EngineModel, "minCacheableTokens" | "cacheReliability" | "standard" | "longContext">,
): EngineModel {
  return {
    providerId,
    modelId: model.modelId,
    displayName: model.displayName,
    contextWindowTokens: model.contextWindowTokens,
    maxOutputTokens: model.maxOutputTokens,
    ...rest,
  };
}

const BUILDERS: Partial<Record<ProviderId, (model: RawModel, min: number | null) => EngineModel>> = {
  anthropic: buildAnthropic,
  openai: buildOpenAI,
  google: buildGoogle,
  mistral: buildMistral,
  deepseek: buildDeepSeek,
  groq: buildGroq,
};

/** Throws if the catalogue is malformed, references unknown sources, or has unsupported providers. */
export function normaliseCatalog(rawCatalog: unknown): EngineCatalog {
  const raw = RawCatalogSchema.parse(rawCatalog);
  const models = raw.providers.flatMap((provider) => {
    const builder = BUILDERS[provider.providerId as ProviderId];
    if (!builder) {
      throw new CatalogAdapterError(`No pricing rules encoded for provider "${provider.providerId}"`);
    }
    return provider.models.map((model) => builder(model, provider.levers.promptCaching.minCacheableTokens));
  });
  const catalog = EngineCatalogSchema.parse({ version: raw.catalogVersion, models });

  // Every price must trace to a source listed in the catalogue.
  const known = new Set(Object.keys(raw.sources));
  for (const sourceId of collectSourceIds(catalog)) {
    if (!known.has(sourceId)) throw new CatalogAdapterError(`Unknown source id "${sourceId}"`);
  }
  return catalog;
}

function collectSourceIds(catalog: EngineCatalog): Set<string> {
  const ids = new Set<string>();
  const addCache = (cache: CachePricing | null) => {
    if (!cache) return;
    ids.add(cache.read.sourceId);
    for (const write of cache.writes) {
      ids.add(write.charge.type === "price" ? write.charge.price.sourceId : write.charge.sourceId);
    }
  };
  const addBand = (band: PriceBand) => {
    ids.add(band.input.sourceId);
    ids.add(band.output.sourceId);
    addCache(band.cache);
    addCache(band.batchCache);
    if (band.batch) {
      ids.add(band.batch.input.sourceId);
      ids.add(band.batch.output.sourceId);
    }
  };
  for (const model of catalog.models) {
    addBand(model.standard);
    if (model.longContext) {
      ids.add(model.longContext.sourceId);
      addBand(model.longContext.band);
    }
  }
  return ids;
}
