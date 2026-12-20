import { z } from "zod";
import {
  FieldSourceSchema,
  IntakeLineSchema,
  PROVIDER_IDS,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  WORKLOAD_LIMITS,
  type FieldSource,
  type IntakeLine,
} from "@/domain";
import type { PromptModel } from "./prompt";

/**
 * Deterministic checks applied to the model's JSON before anything reaches the user. The model's
 * output is untrusted: it is parsed with Zod, bounds are enforced, unknown values are cleared,
 * and a model id is kept only if the description actually names that model.
 */

const rawField = <T extends z.ZodType>(value: T) =>
  z.object({ value: value.nullable(), source: FieldSourceSchema });

/** Shape the model must return (strict schema mirror; bounds are checked separately). */
export const RawExtractionSchema = z.object({
  lines: z.array(
    z.object({
      label: rawField(z.string()),
      providerId: rawField(z.string()),
      modelId: rawField(z.string()),
      requestsPerMonth: rawField(z.number()),
      avgInputTokens: rawField(z.number()),
      avgOutputTokens: rawField(z.number()),
      taskType: rawField(z.string()),
      qualityRequirement: rawField(z.string()),
      cacheablePrefixPercent: rawField(z.number()),
      batchablePercent: rawField(z.number()),
    }),
  ),
  notes: z.array(z.string()),
});

export type NormaliseResult =
  | { ok: true; lines: IntakeLine[]; notes: string[] }
  | { ok: false; reason: "invalid_output" | "nothing_extracted"; detail: string };

const MAX_NOTES = 5;

/**
 * A "long system prompt" can't fit in a few hundred tokens. If the description mentions one and
 * the model still estimated a small input for a line whose input is mostly a repeated prefix, the
 * estimate contradicts the description, so it is cleared for the user to fill in rather than
 * passed on. The threshold is a deliberately low judgement call, not a measured value.
 */
export const LONG_PROMPT_MIN_INPUT_TOKENS = 1_000;
const LONG_PROMPT_PATTERN = /\b(long|longer|large|huge|big|lengthy)\s+(system\s+)?(prompts?|instructions|context)\b/i;
const LONG_PROMPT_PREFIX_SHARE = 50;
const MAX_NOTE_LENGTH = 300;

type Field<T> = { value: T | null; source: FieldSource };
const unknown = <T>(): Field<T> => ({ value: null, source: "unknown" });

/** value null ⇔ source unknown. */
function consistent<T>(field: { value: T | null; source: FieldSource }): Field<T> {
  if (field.value === null || field.source === "unknown") return unknown();
  return { value: field.value, source: field.source };
}

/** Lowercase, punctuation → spaces, so "GPT-6.2 Sol" and "gpt 6 2 sol" match. */
export function normaliseForMatch(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
}

function mentions(description: string, model: PromptModel): boolean {
  const haystack = normaliseForMatch(description);
  return [model.modelId, model.displayName].some((name) => haystack.includes(normaliseForMatch(name)));
}

function enumField<T extends string>(
  field: Field<string>,
  allowed: readonly T[],
  notes: string[],
  what: string,
): Field<T> {
  const f = consistent(field);
  if (f.value === null) return unknown();
  if ((allowed as readonly string[]).includes(f.value)) return { value: f.value as T, source: f.source };
  notes.push(`Ignored an unrecognised ${what}.`);
  return unknown();
}

function intField(field: Field<number>, min: number, max: number, notes: string[], what: string): Field<number> {
  const f = consistent(field);
  if (f.value === null) return unknown();
  if (!Number.isFinite(f.value)) return unknown();
  const rounded = Math.round(f.value);
  if (rounded < min || rounded > max) {
    notes.push(`Ignored an out-of-range ${what}.`);
    return unknown();
  }
  return { value: rounded, source: f.source };
}

function percentField(field: Field<number>, notes: string[], what: string): Field<number> {
  const f = consistent(field);
  if (f.value === null) return unknown();
  if (!Number.isFinite(f.value) || f.value < 0 || f.value > 100) {
    notes.push(`Ignored an out-of-range ${what}.`);
    return unknown();
  }
  return { value: f.value, source: f.source };
}

export function normaliseExtraction(
  raw: unknown,
  context: { description: string; models: readonly PromptModel[] },
): NormaliseResult {
  const parsed = RawExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: "invalid_output", detail: parsed.error.issues[0]?.message ?? "schema mismatch" };
  }

  const notes: string[] = [];
  const lines: IntakeLine[] = [];

  for (const rawLine of parsed.data.lines.slice(0, WORKLOAD_LIMITS.maxLines)) {
    const labelField = consistent(rawLine.label);
    const label: Field<string> =
      labelField.value === null || labelField.value.trim() === ""
        ? unknown()
        : { value: labelField.value.trim().slice(0, WORKLOAD_LIMITS.maxLabelLength), source: labelField.source };

    let providerId = enumField(rawLine.providerId, PROVIDER_IDS, notes, "provider");

    // A model is kept only if it is in the catalogue AND the description names it.
    let modelId: Field<string> = unknown();
    const modelField = consistent(rawLine.modelId);
    if (modelField.value !== null) {
      const model = context.models.find((m) => m.modelId === modelField.value);
      if (!model) {
        notes.push("Ignored a model that isn't in our catalogue.");
      } else if (!mentions(context.description, model)) {
        notes.push(`Your description doesn't name a specific model, so please choose it yourself.`);
      } else {
        modelId = { value: model.modelId, source: "explicit" };
        if (providerId.value !== model.providerId) {
          providerId = { value: model.providerId, source: providerId.value === null ? "inferred" : providerId.source };
        }
      }
    }

    const line: IntakeLine = {
      label,
      providerId,
      modelId,
      requestsPerMonth: intField(rawLine.requestsPerMonth, 1, WORKLOAD_LIMITS.maxRequestsPerMonth, notes, "request volume"),
      avgInputTokens: intField(rawLine.avgInputTokens, 1, WORKLOAD_LIMITS.maxTokensPerRequest, notes, "input token count"),
      avgOutputTokens: intField(rawLine.avgOutputTokens, 1, WORKLOAD_LIMITS.maxTokensPerRequest, notes, "output token count"),
      taskType: enumField(rawLine.taskType, TASK_TYPES, notes, "task type"),
      qualityRequirement: enumField(rawLine.qualityRequirement, QUALITY_REQUIREMENTS, notes, "quality requirement"),
      cacheablePrefixPercent: percentField(rawLine.cacheablePrefixPercent, notes, "repeated-prefix share"),
      batchablePercent: percentField(rawLine.batchablePercent, notes, "batchable share"),
    };

    if (
      LONG_PROMPT_PATTERN.test(context.description) &&
      line.avgInputTokens.source === "inferred" &&
      line.avgInputTokens.value !== null &&
      line.avgInputTokens.value < LONG_PROMPT_MIN_INPUT_TOKENS &&
      (line.cacheablePrefixPercent.value ?? 0) >= LONG_PROMPT_PREFIX_SHARE
    ) {
      line.avgInputTokens = unknown();
      notes.push(
        "Your description mentions a long prompt, but the AI estimated under 1,000 input tokens, so please enter your real input size.",
      );
    }

    // A line with nothing usable is dropped.
    const hasAnyValue = Object.values(line).some((f) => f.value !== null);
    if (hasAnyValue) lines.push(IntakeLineSchema.parse(line));
  }

  const modelNotes = parsed.data.notes
    .map((note) => note.trim().slice(0, MAX_NOTE_LENGTH))
    .filter((note) => note.length > 0);
  const allNotes = [...new Set([...modelNotes, ...notes])].slice(0, MAX_NOTES);

  if (lines.length === 0) {
    return { ok: false, reason: "nothing_extracted", detail: allNotes[0] ?? "no workload lines" };
  }
  return { ok: true, lines, notes: allNotes };
}
