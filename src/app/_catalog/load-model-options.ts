import { z } from "zod";
import { ModelIdSchema, ProviderIdSchema } from "@/domain";
import { ModelOptionSchema, type ModelOption } from "@/components/workload-form";
import pricingCatalog from "@/data/pricing-catalog.json";

/**
 * Adapter from the source-cited pricing catalogue (`src/data/pricing-catalog.json`) to the
 * `ModelOption` list the workload form needs.
 *
 * Only the fields used here are validated; everything else in the catalogue (prices, sources,
 * notes) is ignored by this adapter. A malformed catalogue throws, which fails the build loudly
 * instead of shipping a broken model list.
 */
const CatalogSlotSchema = ModelIdSchema.nullable();

const CatalogForFormSchema = z.object({
  providers: z
    .array(
      z.object({
        providerId: ProviderIdSchema,
        tierClassification: z.object({
          flagship: CatalogSlotSchema,
          mid: CatalogSlotSchema,
          smallest: CatalogSlotSchema,
        }),
        models: z
          .array(z.object({ modelId: ModelIdSchema, displayName: z.string().trim().min(1) }))
          .min(1),
      }),
    )
    .min(1),
});

/**
 * Every model listed for a provider becomes an option, so users can pick the model they run
 * today. Size class comes from the provider's `tierClassification`; models outside the
 * flagship / mid / smallest picks get `sizeClass: null`.
 */
export function toModelOptions(catalog: unknown): readonly ModelOption[] {
  const { providers } = CatalogForFormSchema.parse(catalog);

  const options = providers.flatMap(({ providerId, tierClassification, models }) =>
    models.map((model) => ({
      providerId,
      modelId: model.modelId,
      displayName: model.displayName,
      sizeClass:
        model.modelId === tierClassification.flagship
          ? ("flagship" as const)
          : model.modelId === tierClassification.mid
            ? ("mid" as const)
            : model.modelId === tierClassification.smallest
              ? ("small" as const)
              : null,
    })),
  );

  return z
    .array(ModelOptionSchema)
    .superRefine((list, ctx) => {
      const seen = new Set<string>();
      list.forEach((option, index) => {
        const key = `${option.providerId}/${option.modelId}`;
        if (seen.has(key)) {
          ctx.addIssue({ code: "custom", message: `Duplicate model: ${key}`, path: [index] });
        }
        seen.add(key);
      });
    })
    .parse(options);
}

const MODEL_OPTIONS = toModelOptions(pricingCatalog);

/** The single place that decides where the workload form's models come from. */
export async function loadModelOptions(): Promise<readonly ModelOption[]> {
  return MODEL_OPTIONS;
}
