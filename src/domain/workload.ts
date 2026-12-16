import { z } from "zod";
import { ModelIdSchema, ProviderIdSchema } from "./provider";
import { QualityRequirementSchema } from "./quality";
import { TaskTypeSchema } from "./task-type";

/**
 * Input bounds. Generous enough for real workloads, tight enough to reject garbage and keep
 * engine arithmetic well inside safe-integer range.
 */
export const WORKLOAD_LIMITS = {
  maxLines: 20,
  maxLabelLength: 80,
  maxRequestsPerMonth: 10_000_000_000,
  maxTokensPerRequest: 10_000_000,
} as const;

/** A fraction in [0, 1]. The UI shows percentages; the domain stores fractions. */
export const ShareSchema = z.number().finite().min(0).max(1);

const tokenCount = z.int().min(0).max(WORKLOAD_LIMITS.maxTokensPerRequest);

/** One line of a workload, e.g. "support chat on model A". */
export const WorkloadLineSchema = z.strictObject({
  /** Client-generated id, unique within a workload. */
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().max(WORKLOAD_LIMITS.maxLabelLength).optional(),
  providerId: ProviderIdSchema,
  modelId: ModelIdSchema,
  requestsPerMonth: z.int().min(0).max(WORKLOAD_LIMITS.maxRequestsPerMonth),
  avgInputTokens: tokenCount,
  avgOutputTokens: tokenCount,
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  /** Share of input tokens that is a repeated prefix (system prompt, shared context). */
  cacheablePrefixShare: ShareSchema,
  /** Share of requests that can wait up to 24 hours. */
  batchableShare: ShareSchema,
});
export type WorkloadLine = z.infer<typeof WorkloadLineSchema>;

/** A whole workload: one or more lines with unique ids. */
export const WorkloadSchema = z.strictObject({
  lines: z
    .array(WorkloadLineSchema)
    .min(1)
    .max(WORKLOAD_LIMITS.maxLines)
    .superRefine((lines, ctx) => {
      const seen = new Set<string>();
      lines.forEach((line, index) => {
        if (seen.has(line.id)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate line id: ${line.id}`,
            path: [index, "id"],
          });
        }
        seen.add(line.id);
      });
    }),
});
export type Workload = z.infer<typeof WorkloadSchema>;
