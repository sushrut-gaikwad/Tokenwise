import { z } from "zod";
import { FieldProvenanceSchema, QUALITY_REQUIREMENTS, TASK_TYPES, WORKLOAD_LIMITS } from "@/domain";
import {
  createEmptyForm,
  MAX_INPUT_LENGTH,
  type WorkloadFormValues,
  type WorkloadLineFormValues,
} from "./form-schema";
import { isKnownModel, modelsForProvider, type ModelOption } from "./model-options";

/** Bump the version when the stored shape changes; older drafts are then discarded safely. */
export const DRAFT_STORAGE_KEY = "tokenwise:workload-draft";
const DRAFT_VERSION = 1;

/**
 * Shape check for a stored draft. Values stay strings (a half-typed form is a valid draft), but
 * every field must be present and bounded so a tampered or corrupted entry can't break the form.
 */
const draftText = z.string().max(200);
const DraftLineSchema = z.object({
  label: draftText,
  providerId: draftText,
  modelId: draftText,
  requestsPerMonth: z.string().max(MAX_INPUT_LENGTH),
  avgInputTokens: z.string().max(MAX_INPUT_LENGTH),
  avgOutputTokens: z.string().max(MAX_INPUT_LENGTH),
  taskType: draftText,
  qualityRequirement: draftText,
  cacheablePrefixPercent: z.string().max(MAX_INPUT_LENGTH),
  batchablePercent: z.string().max(MAX_INPUT_LENGTH),
  // Unreadable markers are dropped rather than discarding the whole draft.
  provenance: FieldProvenanceSchema.optional().catch(undefined),
});
const DraftSchema = z.object({
  version: z.literal(DRAFT_VERSION),
  lines: z.array(DraftLineSchema).min(1).max(WORKLOAD_LIMITS.maxLines),
});

export type DraftRestoreStatus =
  /** Nothing stored (or storage unavailable): started fresh. */
  | "none"
  /** Stored draft restored as-is. */
  | "restored"
  /** Restored, but some selections no longer exist in the catalogue and were cleared. */
  | "restored-with-changes"
  /** Stored data was unreadable and was discarded. */
  | "discarded";

export interface LoadedDraft {
  values: WorkloadFormValues;
  status: DraftRestoreStatus;
}

function getStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Access can throw (e.g. storage disabled by browser policy).
    return null;
  }
}

const includes = (list: readonly string[], value: string) => list.includes(value);

/** Clears select values that no longer match an available option. */
function sanitizeLine(
  line: WorkloadLineFormValues,
  modelOptions: readonly ModelOption[],
): { line: WorkloadLineFormValues; changed: boolean } {
  const next = { ...line };
  if (next.providerId && modelsForProvider(modelOptions, next.providerId).length === 0) {
    next.providerId = "";
  }
  if (next.modelId && !isKnownModel(modelOptions, next.providerId, next.modelId)) {
    next.modelId = "";
  }
  if (next.taskType && !includes(TASK_TYPES, next.taskType)) next.taskType = "";
  if (next.qualityRequirement && !includes(QUALITY_REQUIREMENTS, next.qualityRequirement)) {
    next.qualityRequirement = "";
  }
  const changed = (Object.keys(next) as (keyof WorkloadLineFormValues)[]).some(
    (key) => next[key] !== line[key],
  );
  return { line: next, changed };
}

export function loadWorkloadDraft(modelOptions: readonly ModelOption[]): LoadedDraft {
  const storage = getStorage();
  let raw: string | null = null;
  try {
    raw = storage?.getItem(DRAFT_STORAGE_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (raw === null) return { values: createEmptyForm(), status: "none" };

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    clearWorkloadDraft();
    return { values: createEmptyForm(), status: "discarded" };
  }

  const draft = DraftSchema.safeParse(parsedJson);
  if (!draft.success) {
    clearWorkloadDraft();
    return { values: createEmptyForm(), status: "discarded" };
  }

  let changed = false;
  const lines = draft.data.lines.map((line) => {
    const result = sanitizeLine(line, modelOptions);
    changed ||= result.changed;
    return result.line;
  });
  return { values: { lines }, status: changed ? "restored-with-changes" : "restored" };
}

/** Best effort: a full or unavailable storage must never break the form. */
export function saveWorkloadDraft(values: WorkloadFormValues): void {
  try {
    getStorage()?.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ version: DRAFT_VERSION, lines: values.lines }),
    );
  } catch {
    // Ignore quota or permission errors.
  }
}

export function clearWorkloadDraft(): void {
  try {
    getStorage()?.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore.
  }
}
