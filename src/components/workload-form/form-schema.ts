import { z } from "zod";
import {
  FieldProvenanceSchema,
  PROVIDER_IDS,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  WORKLOAD_LIMITS,
  WorkloadSchema,
  type Workload,
} from "@/domain";
import { isKnownModel, type ModelOption } from "./model-options";

/**
 * Form values are what the inputs hold: strings, with shares typed as percentages (0–100).
 * The schema below validates them and transforms them into the domain `Workload`
 * (numbers, shares as fractions 0–1), then re-checks the result against `WorkloadSchema`.
 */
export const MAX_INPUT_LENGTH = 32;

const integerFormat = new Intl.NumberFormat("en-US");

/** Accepts "40000", "40,000", "40 000" or "40_000". */
function wholeNumberField(min: number, max: number) {
  return z
    .string()
    .max(MAX_INPUT_LENGTH, "Value is too long")
    .trim()
    .min(1, "Enter a number")
    .transform((raw, ctx) => {
      const cleaned = raw.replace(/[\s,_]/g, "");
      if (!/^\d+$/.test(cleaned)) {
        ctx.addIssue({ code: "custom", message: "Enter a whole number, for example 40000" });
        return z.NEVER;
      }
      const value = Number(cleaned);
      if (value < min) {
        ctx.addIssue({ code: "custom", message: `Must be at least ${integerFormat.format(min)}` });
        return z.NEVER;
      }
      if (value > max) {
        ctx.addIssue({ code: "custom", message: `Must be at most ${integerFormat.format(max)}` });
        return z.NEVER;
      }
      return value;
    });
}

/** A percentage 0–100 (decimals allowed), output as a fraction 0–1. */
function percentField() {
  return z
    .string()
    .max(MAX_INPUT_LENGTH, "Value is too long")
    .trim()
    .min(1, "Enter a percentage from 0 to 100")
    .transform((raw, ctx) => {
      const cleaned = raw.replace(/%$/, "").trim();
      if (!/^\d+(\.\d+)?$/.test(cleaned)) {
        ctx.addIssue({ code: "custom", message: "Enter a percentage from 0 to 100" });
        return z.NEVER;
      }
      const value = Number(cleaned);
      if (value > 100) {
        ctx.addIssue({ code: "custom", message: "Must be 100% or less" });
        return z.NEVER;
      }
      return value / 100;
    });
}

function choiceField<const T extends readonly [string, ...string[]]>(values: T, message: string) {
  return z
    .string()
    .min(1, message)
    .pipe(z.enum(values, { error: message }));
}

export function createWorkloadFormSchema(modelOptions: readonly ModelOption[]) {
  const lineSchema = z
    .object({
      label: z
        .string()
        .trim()
        .max(
          WORKLOAD_LIMITS.maxLabelLength,
          `Use ${WORKLOAD_LIMITS.maxLabelLength} characters or fewer`,
        ),
      providerId: choiceField(PROVIDER_IDS, "Choose a provider"),
      modelId: z.string().min(1, "Choose a model"),
      requestsPerMonth: wholeNumberField(1, WORKLOAD_LIMITS.maxRequestsPerMonth),
      avgInputTokens: wholeNumberField(1, WORKLOAD_LIMITS.maxTokensPerRequest),
      avgOutputTokens: wholeNumberField(1, WORKLOAD_LIMITS.maxTokensPerRequest),
      taskType: choiceField(TASK_TYPES, "Choose a task type"),
      qualityRequirement: choiceField(QUALITY_REQUIREMENTS, "Choose a quality requirement"),
      cacheablePrefixPercent: percentField(),
      batchablePercent: percentField(),
      /** AI-intake provenance markers; ignored by validation and the engine. */
      provenance: FieldProvenanceSchema.optional(),
    })
    .superRefine((line, ctx) => {
      if (!isKnownModel(modelOptions, line.providerId, line.modelId)) {
        ctx.addIssue({
          code: "custom",
          message: "Choose a model offered by this provider",
          path: ["modelId"],
        });
      }
    });

  return z
    .object({
      lines: z
        .array(lineSchema)
        .min(1, "Add at least one workload")
        .max(WORKLOAD_LIMITS.maxLines, `Add at most ${WORKLOAD_LIMITS.maxLines} workloads`),
    })
    .transform(
      ({ lines }): Workload => ({
        lines: lines.map((line, index) => ({
          // Ids only need to be unique within one workload; position is enough and deterministic.
          id: `line-${index + 1}`,
          ...(line.label ? { label: line.label } : {}),
          providerId: line.providerId,
          modelId: line.modelId,
          requestsPerMonth: line.requestsPerMonth,
          avgInputTokens: line.avgInputTokens,
          avgOutputTokens: line.avgOutputTokens,
          taskType: line.taskType,
          qualityRequirement: line.qualityRequirement,
          cacheablePrefixShare: line.cacheablePrefixPercent,
          batchableShare: line.batchablePercent,
        })),
      }),
    )
    .pipe(WorkloadSchema);
}

export type WorkloadFormSchema = ReturnType<typeof createWorkloadFormSchema>;
/** Raw values held by the form inputs. */
export type WorkloadFormValues = z.input<WorkloadFormSchema>;
export type WorkloadLineFormValues = WorkloadFormValues["lines"][number];

export function createEmptyLine(): WorkloadLineFormValues {
  return {
    label: "",
    providerId: "",
    modelId: "",
    requestsPerMonth: "",
    avgInputTokens: "",
    avgOutputTokens: "",
    taskType: "",
    qualityRequirement: "",
    cacheablePrefixPercent: "0",
    batchablePercent: "0",
    provenance: {},
  };
}

export function createEmptyForm(): WorkloadFormValues {
  return { lines: [createEmptyLine()] };
}

export type ParseWorkloadResult =
  | { success: true; workload: Workload }
  | { success: false; error: z.ZodError };

/**
 * The submission interface for the cost engine: raw form values in, a validated domain
 * `Workload` out. Pure, so it can be called outside React (tests, server, AI intake review).
 */
export function parseWorkloadForm(
  values: unknown,
  modelOptions: readonly ModelOption[],
): ParseWorkloadResult {
  const result = createWorkloadFormSchema(modelOptions).safeParse(values);
  return result.success
    ? { success: true, workload: result.data }
    : { success: false, error: result.error };
}
