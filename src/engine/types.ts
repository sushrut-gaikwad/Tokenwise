import { z } from "zod";
import {
  ModelIdSchema,
  ProviderIdSchema,
  QualityTierSchema,
  TaskTypeSchema,
} from "@/domain";

/**
 * Engine-internal pricing model. Normalised from the source-cited catalogue by
 * `catalog-adapter.ts`, so the math never has to know each provider's raw JSON shape.
 * All prices are USD per 1,000,000 tokens.
 */

const UsdPerMTok = z.number().finite().nonnegative();

/** A price plus where it came from. Derived prices must carry the formula that produced them. */
export const PriceSchema = z
  .strictObject({
    usdPerMTok: UsdPerMTok,
    provenance: z.enum(["verified", "derived"]),
    /** Key into the catalogue's `sources` map. */
    sourceId: z.string().min(1),
    derivation: z.string().min(1).optional(),
  })
  .refine((price) => price.provenance === "verified" || price.derivation !== undefined, {
    message: "Derived prices must state their derivation",
  });
export type Price = z.infer<typeof PriceSchema>;

/**
 * What a cache write (a miss) costs.
 * - `price`: an explicit write price (e.g. Anthropic 1.25x input for a 5-minute TTL).
 * - `base-input`: billed as ordinary input for the band in use. `basis` records whether the
 *   provider states there is no write charge, or simply doesn't say.
 */
export const CacheWriteChargeSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("price"), price: PriceSchema }),
  z.strictObject({
    type: z.literal("base-input"),
    basis: z.enum(["no-charge-stated", "not-stated"]),
    sourceId: z.string().min(1),
  }),
]);
export type CacheWriteCharge = z.infer<typeof CacheWriteChargeSchema>;

export const CacheWriteOptionSchema = z.strictObject({
  /** Cache lifetime in minutes; `null` when the provider doesn't state one (an assumption is used). */
  ttlMinutes: z.number().finite().positive().nullable(),
  charge: CacheWriteChargeSchema,
});
export type CacheWriteOption = z.infer<typeof CacheWriteOptionSchema>;

export const CachePricingSchema = z.strictObject({
  read: PriceSchema,
  /** One entry per cache lifetime the provider offers. Must be non-empty. */
  writes: z.array(CacheWriteOptionSchema).min(1),
});
export type CachePricing = z.infer<typeof CachePricingSchema>;

export const PriceBandSchema = z.strictObject({
  input: PriceSchema,
  output: PriceSchema,
  /** `null` = caching can't be modelled in this band (unsupported, or a needed price is missing). */
  cache: CachePricingSchema.nullable(),
  /** `null` = no batch API, or no batch price for this band. */
  batch: z.strictObject({ input: PriceSchema, output: PriceSchema }).nullable(),
  /**
   * Cache prices *inside* batch requests. Present only where the provider documents that batch
   * and caching combine; otherwise `null` and the engine never stacks the two discounts.
   */
  batchCache: CachePricingSchema.nullable(),
});
export type PriceBand = z.infer<typeof PriceBandSchema>;

export const EngineModelSchema = z.strictObject({
  providerId: ProviderIdSchema,
  modelId: ModelIdSchema,
  displayName: z.string().min(1),
  contextWindowTokens: z.int().positive(),
  /** `null` = not stated by the provider; only the context window is checked. */
  maxOutputTokens: z.int().positive().nullable(),
  /** `null` = provider states no minimum. */
  minCacheableTokens: z
    .strictObject({
      tokens: z.int().nonnegative(),
      basis: z.enum(["stated", "conservative-upper-bound"]),
    })
    .nullable(),
  /** Whether the provider promises cache hits or treats caching as best-effort. */
  cacheReliability: z.enum(["controllable", "automatic", "best-effort"]),
  standard: PriceBandSchema,
  /** A higher price band billed for the whole request when input exceeds the threshold. */
  longContext: z
    .strictObject({
      aboveInputTokens: z.int().positive(),
      band: PriceBandSchema,
      sourceId: z.string().min(1),
    })
    .nullable(),
});
export type EngineModel = z.infer<typeof EngineModelSchema>;

export const EngineCatalogSchema = z
  .strictObject({
    version: z.string().min(1),
    models: z.array(EngineModelSchema).min(1),
  })
  .superRefine((catalog, ctx) => {
    const seen = new Set<string>();
    catalog.models.forEach((model, index) => {
      const key = `${model.providerId}/${model.modelId}`;
      if (seen.has(key)) {
        ctx.addIssue({ code: "custom", message: `Duplicate model ${key}`, path: ["models", index] });
      }
      seen.add(key);
    });
  });
export type EngineCatalog = z.infer<typeof EngineCatalogSchema>;

/**
 * How a tier placement was justified (MODEL_TIERS.md rules): a task-specific benchmark, a
 * general-capability index used as a proxy, or the provider's own documentation (basic only).
 */
export const TIER_BASES = ["benchmark", "proxy-benchmark", "provider-doc"] as const;
export const TierBasisSchema = z.enum(TIER_BASES);
export type TierBasis = z.infer<typeof TierBasisSchema>;

/**
 * Quality placement of one model for one task type. Every entry must cite a public benchmark,
 * leaderboard or provider doc (see MODEL_TIERS.md). Injected into the engine; never guessed.
 * Unknown placements are simply absent: an absent model is never eligible.
 */
export const QualityTierEntrySchema = z
  .strictObject({
    providerId: ProviderIdSchema,
    modelId: ModelIdSchema,
    taskType: TaskTypeSchema,
    tier: QualityTierSchema,
    basis: TierBasisSchema,
    sourceUrls: z.array(z.url()).min(1),
  })
  .refine((entry) => entry.basis !== "provider-doc" || entry.tier === "basic", {
    message: "Provider documentation can only justify the basic tier",
  });
export type QualityTierEntry = z.infer<typeof QualityTierEntrySchema>;

export const QualityTierTableSchema = z.array(QualityTierEntrySchema).superRefine((rows, ctx) => {
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    const key = `${row.providerId}/${row.modelId}/${row.taskType}`;
    if (seen.has(key)) {
      ctx.addIssue({ code: "custom", message: `Duplicate tier entry ${key}`, path: [index] });
    }
    seen.add(key);
  });
});
export type QualityTierTable = z.infer<typeof QualityTierTableSchema>;

/** Modelling assumptions. Every one is surfaced in the report; none is a measured fact. */
export const EngineAssumptionsSchema = z.strictObject({
  /** Hypothetical share of requests that are "easy" enough to route. Not measured traffic. */
  routingShare: z.number().finite().gt(0).lt(1),
  /** Upper bound on any estimated cache hit rate. */
  cacheHitRateCap: z.number().finite().min(0).max(1),
  /** Cache lifetime used when a provider doesn't state one. */
  assumedCacheTtlMinutes: z.number().finite().positive(),
  /** Month length used to count cache lifetimes per month. */
  daysPerMonth: z.number().finite().positive().max(31),
  /** Meterline's hypothetical flat committed-capacity discount off list price. */
  commitmentDiscount: z.number().finite().min(0).lt(1),
});
export type EngineAssumptions = z.infer<typeof EngineAssumptionsSchema>;

export const DEFAULT_ASSUMPTIONS: EngineAssumptions = {
  routingShare: 0.3,
  cacheHitRateCap: 0.9,
  assumedCacheTtlMinutes: 5,
  daysPerMonth: 30,
  commitmentDiscount: 0.2,
};

export const MONTHS_PER_YEAR = 12;
export const TOKENS_PER_PRICE_UNIT = 1_000_000;
