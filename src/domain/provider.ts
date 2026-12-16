import { z } from "zod";

/**
 * Providers the spec requires, plus hosted open-weight serving providers.
 * Which models each one offers is data (src/data), not part of the domain vocabulary.
 */
export const PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
  "together",
] as const;

export const ProviderIdSchema = z.enum(PROVIDER_IDS);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

/** A provider's own model identifier, e.g. the string sent in the API `model` field. */
export const ModelIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/, "Invalid model id");
export type ModelId = z.infer<typeof ModelIdSchema>;
