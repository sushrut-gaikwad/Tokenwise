import { z } from "zod";
import { ModelPricingSchema, ModelSizeClassSchema, PROVIDER_IDS, type ProviderId } from "@/domain";

/**
 * The slice of the model catalogue the workload form needs, derived from `ModelPricingSchema`.
 * `sizeClass` is nullable here: a provider can list models beyond its flagship / mid / smallest
 * picks, and users must still be able to select the model they run today.
 */
export const ModelOptionSchema = ModelPricingSchema.pick({
  providerId: true,
  modelId: true,
  displayName: true,
}).extend({ sizeClass: ModelSizeClassSchema.nullable() });
export type ModelOption = z.infer<typeof ModelOptionSchema>;

export const PROVIDER_LABELS: Readonly<Record<ProviderId, string>> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google (Gemini)",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  groq: "Groq (open-weight)",
  together: "Together AI (open-weight)",
};

/** Providers that have at least one model, in the canonical PROVIDER_IDS order. */
export function providersWithModels(options: readonly ModelOption[]): ProviderId[] {
  const present = new Set(options.map((option) => option.providerId));
  return PROVIDER_IDS.filter((id) => present.has(id));
}

export function modelsForProvider(
  options: readonly ModelOption[],
  providerId: string,
): ModelOption[] {
  return options.filter((option) => option.providerId === providerId);
}

export function isKnownModel(
  options: readonly ModelOption[],
  providerId: string,
  modelId: string,
): boolean {
  return options.some(
    (option) => option.providerId === providerId && option.modelId === modelId,
  );
}
