import { describe, expect, it } from "vitest";
import type { IntakeLine } from "@/domain";
import { parseWorkloadForm } from "./form-schema";
import { hasAiFilledValues, intakeLinesToFormValues } from "./intake-to-form";
import type { ModelOption } from "./model-options";

const MODELS: ModelOption[] = [
  { providerId: "openai", modelId: "gpt-6.2-sol", displayName: "GPT-6.2 Sol", sizeClass: "mid" },
];

const line: IntakeLine = {
  label: { value: "Support bot", source: "explicit" },
  providerId: { value: "openai", source: "inferred" },
  modelId: { value: null, source: "unknown" },
  requestsPerMonth: { value: 40000, source: "explicit" },
  avgInputTokens: { value: 3000, source: "inferred" },
  avgOutputTokens: { value: 300, source: "inferred" },
  taskType: { value: "chat", source: "explicit" },
  qualityRequirement: { value: null, source: "unknown" },
  cacheablePrefixPercent: { value: 70, source: "inferred" },
  batchablePercent: { value: 0, source: "inferred" },
};

describe("intakeLinesToFormValues", () => {
  it("fills known values, leaves unknown ones empty and records provenance", () => {
    const values = intakeLinesToFormValues([line]);
    const formLine = values.lines[0];
    expect(formLine?.requestsPerMonth).toBe("40000");
    expect(formLine?.modelId).toBe(""); // unknown → user must choose
    expect(formLine?.qualityRequirement).toBe("");
    expect(formLine?.cacheablePrefixPercent).toBe("70");
    expect(formLine?.provenance).toMatchObject({
      requestsPerMonth: "explicit",
      avgInputTokens: "inferred",
      modelId: "unknown",
    });
    expect(hasAiFilledValues(values)).toBe(true);
  });

  it("requires the user to fill unknown fields before the workload validates", () => {
    const result = parseWorkloadForm(intakeLinesToFormValues([line]), MODELS);
    expect(result.success).toBe(false);
  });

  it("validates once the user completes the missing fields, and drops provenance", () => {
    const values = intakeLinesToFormValues([line]);
    const first = values.lines[0];
    if (!first) throw new Error("missing line");
    first.modelId = "gpt-6.2-sol";
    first.qualityRequirement = "good_enough";
    const result = parseWorkloadForm(values, MODELS);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.workload.lines[0]).not.toHaveProperty("provenance");
    expect(result.workload.lines[0]?.cacheablePrefixShare).toBeCloseTo(0.7, 12);
  });

  it("reports no AI values once every marker is cleared", () => {
    const values = intakeLinesToFormValues([line]);
    for (const formLine of values.lines) formLine.provenance = {};
    expect(hasAiFilledValues(values)).toBe(false);
  });
});
