import { z } from "zod";
import { ModelIdSchema, ProviderIdSchema } from "./provider";

/** USD per 1,000,000 tokens. Non-negative and finite. */
export const UsdPerMTokSchema = z.number().finite().nonnegative();
export type UsdPerMTok = z.infer<typeof UsdPerMTokSchema>;

/** Where a price came from. Every price in the catalog must carry one (see PRICING_SOURCES.md). */
export const PriceSourceSchema = z.strictObject({
  url: z.url({ protocol: /^https$/ }),
  /** Date the page was checked, YYYY-MM-DD. */
  checkedOn: z.iso.date(),
});
export type PriceSource = z.infer<typeof PriceSourceSchema>;

/** Model size class within its provider's line-up: flagship, mid-tier or smallest. */
export const MODEL_SIZE_CLASSES = ["flagship", "mid", "small"] as const;
export const ModelSizeClassSchema = z.enum(MODEL_SIZE_CLASSES);
export type ModelSizeClass = z.infer<typeof ModelSizeClassSchema>;

export const CachePricingSchema = z.strictObject({
  /** Price of input tokens read from cache. */
  readPerMTok: UsdPerMTokSchema,
  /**
   * Price of writing tokens into the cache. `null` when the provider charges no separate write
   * price (writes billed as normal input).
   */
  writePerMTok: UsdPerMTokSchema.nullable(),
  source: PriceSourceSchema,
});
export type CachePricing = z.infer<typeof CachePricingSchema>;

export const BatchPricingSchema = z.strictObject({
  inputPerMTok: UsdPerMTokSchema,
  outputPerMTok: UsdPerMTokSchema,
  source: PriceSourceSchema,
});
export type BatchPricing = z.infer<typeof BatchPricingSchema>;

/**
 * List pricing for one model. `cache` / `batch` are `null` when the provider does not offer that
 * lever for this model — the engine must then report 0 savings for it, never guess.
 */
export const ModelPricingSchema = z.strictObject({
  providerId: ProviderIdSchema,
  modelId: ModelIdSchema,
  displayName: z.string().trim().min(1).max(100),
  sizeClass: ModelSizeClassSchema,
  inputPerMTok: UsdPerMTokSchema,
  outputPerMTok: UsdPerMTokSchema,
  source: PriceSourceSchema,
  cache: CachePricingSchema.nullable(),
  batch: BatchPricingSchema.nullable(),
});
export type ModelPricing = z.infer<typeof ModelPricingSchema>;

/** Stable key for a model across providers (the same model id can exist on Groq and Together). */
export function modelKey(model: Pick<ModelPricing, "providerId" | "modelId">): string {
  return `${model.providerId}/${model.modelId}`;
}

/** The full price catalog. Rejects duplicate provider/model pairs. */
export const ModelCatalogSchema = z
  .array(ModelPricingSchema)
  .superRefine((models, ctx) => {
    const seen = new Set<string>();
    models.forEach((model, index) => {
      const key = modelKey(model);
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate model in catalog: ${key}`,
          path: [index, "modelId"],
        });
      }
      seen.add(key);
    });
  });
export type ModelCatalog = z.infer<typeof ModelCatalogSchema>;
