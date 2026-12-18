import { INTAKE_FIELD_NAMES, type FieldProvenance, type IntakeLine } from "@/domain";
import type { WorkloadFormValues, WorkloadLineFormValues } from "./form-schema";

/**
 * Turns validated intake lines into editable form values. Unknown values become empty fields
 * (the user must fill them in); every field keeps a provenance marker so the form can show
 * what was stated, what was estimated and what is missing.
 */
export function intakeLinesToFormValues(lines: readonly IntakeLine[]): WorkloadFormValues {
  return { lines: lines.map(intakeLineToFormLine) };
}

function text(value: string | number | null): string {
  return value === null ? "" : String(value);
}

export function intakeLineToFormLine(line: IntakeLine): WorkloadLineFormValues {
  const provenance: FieldProvenance = {};
  for (const name of INTAKE_FIELD_NAMES) provenance[name] = line[name].source;
  return {
    label: text(line.label.value),
    providerId: text(line.providerId.value),
    modelId: text(line.modelId.value),
    requestsPerMonth: text(line.requestsPerMonth.value),
    avgInputTokens: text(line.avgInputTokens.value),
    avgOutputTokens: text(line.avgOutputTokens.value),
    taskType: text(line.taskType.value),
    qualityRequirement: text(line.qualityRequirement.value),
    cacheablePrefixPercent: text(line.cacheablePrefixPercent.value),
    batchablePercent: text(line.batchablePercent.value),
    provenance,
  };
}

/** True when any line still carries an AI provenance marker the user hasn't edited away. */
export function hasAiFilledValues(values: Pick<WorkloadFormValues, "lines">): boolean {
  return values.lines.some((line) => Object.keys(line.provenance ?? {}).length > 0);
}
