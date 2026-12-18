import { z } from "zod";
import { ProviderIdSchema } from "./provider";
import { QualityRequirementSchema } from "./quality";
import { TaskTypeSchema } from "./task-type";
import { WORKLOAD_LIMITS } from "./workload";

/**
 * Plain-English intake contract. The LLM turns a free-text description into draft workload
 * lines; every field says where its value came from:
 * - explicit: stated in the description ("40k chats a month")
 * - inferred: estimated from context ("long system prompt" → high prefix share)
 * - unknown:  not determinable; value is null and the user must fill it in
 */
export const FIELD_SOURCES = ["explicit", "inferred", "unknown"] as const;
export const FieldSourceSchema = z.enum(FIELD_SOURCES);
export type FieldSource = z.infer<typeof FieldSourceSchema>;

/** Maximum description length accepted by the intake endpoint (characters). */
export const INTAKE_MAX_DESCRIPTION_CHARS = 2_000;

export const IntakeRequestSchema = z.strictObject({
  description: z.string().trim().min(1, "Describe your workload first").max(INTAKE_MAX_DESCRIPTION_CHARS),
});
export type IntakeRequest = z.infer<typeof IntakeRequestSchema>;

function field<T extends z.ZodType>(value: T) {
  return z.strictObject({ value: value.nullable(), source: FieldSourceSchema });
}

/** One extracted line after server-side normalisation (bounds enforced, models checked). */
export const IntakeLineSchema = z.strictObject({
  label: field(z.string().max(WORKLOAD_LIMITS.maxLabelLength)),
  providerId: field(ProviderIdSchema),
  modelId: field(z.string().min(1).max(100)),
  requestsPerMonth: field(z.int().min(1).max(WORKLOAD_LIMITS.maxRequestsPerMonth)),
  avgInputTokens: field(z.int().min(1).max(WORKLOAD_LIMITS.maxTokensPerRequest)),
  avgOutputTokens: field(z.int().min(1).max(WORKLOAD_LIMITS.maxTokensPerRequest)),
  taskType: field(TaskTypeSchema),
  qualityRequirement: field(QualityRequirementSchema),
  /** Percentages 0–100, as the form shows them. */
  cacheablePrefixPercent: field(z.number().finite().min(0).max(100)),
  batchablePercent: field(z.number().finite().min(0).max(100)),
});
export type IntakeLine = z.infer<typeof IntakeLineSchema>;

/** Field names shared by intake lines and the manual form's line values. */
export const INTAKE_FIELD_NAMES = [
  "label",
  "providerId",
  "modelId",
  "requestsPerMonth",
  "avgInputTokens",
  "avgOutputTokens",
  "taskType",
  "qualityRequirement",
  "cacheablePrefixPercent",
  "batchablePercent",
] as const satisfies readonly (keyof IntakeLine)[];
export type IntakeFieldName = (typeof INTAKE_FIELD_NAMES)[number];

/** Where each AI-filled form value came from. Cleared per field once the user edits it. */
export const FieldProvenanceSchema = z.partialRecord(z.enum(INTAKE_FIELD_NAMES), FieldSourceSchema);
export type FieldProvenance = z.infer<typeof FieldProvenanceSchema>;

export const INTAKE_FALLBACK_REASONS = [
  "disabled",
  "input_too_long",
  "invalid_request",
  "rate_limited",
  "budget_exhausted",
  "provider_rate_limited",
  "timeout",
  "unavailable",
  "invalid_output",
  "nothing_extracted",
] as const;
export const IntakeFallbackReasonSchema = z.enum(INTAKE_FALLBACK_REASONS);
export type IntakeFallbackReason = z.infer<typeof IntakeFallbackReasonSchema>;

export const IntakeResponseSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("ok"),
    lines: z.array(IntakeLineSchema).min(1).max(WORKLOAD_LIMITS.maxLines),
    /** Short notes about things the extractor could not map (shown to the user). */
    notes: z.array(z.string().max(300)).max(10),
  }),
  z.strictObject({
    status: z.literal("fallback"),
    reason: IntakeFallbackReasonSchema,
    message: z.string(),
  }),
]);
export type IntakeResponse = z.infer<typeof IntakeResponseSchema>;

/** User-facing fallback messages. Every one points back to the manual form. */
export const INTAKE_FALLBACK_MESSAGES: Readonly<Record<IntakeFallbackReason, string>> = {
  disabled: "AI-assisted entry is turned off right now. Please fill in the form below.",
  input_too_long: `Your description is longer than ${INTAKE_MAX_DESCRIPTION_CHARS.toLocaleString("en-US")} characters. Shorten it, or fill in the form below.`,
  invalid_request: "We couldn't read that request. Please try again, or fill in the form below.",
  rate_limited: "You've used the AI helper several times in the last hour. Please fill in the form below, or try again later.",
  budget_exhausted: "The AI helper has reached today's usage limit. The form below works the same without it.",
  provider_rate_limited: "The AI provider is busy right now. Please fill in the form below, or try again in a minute.",
  timeout: "The AI helper took too long to answer. Please fill in the form below, or try again.",
  unavailable: "The AI helper is unavailable right now. Please fill in the form below.",
  invalid_output: "We couldn't read the AI's answer reliably, so nothing was filled in. Please fill in the form below.",
  nothing_extracted: "We couldn't find a workload in that description. Try naming the model, volume and task, or fill in the form below.",
};
