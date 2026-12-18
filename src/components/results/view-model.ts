import type { LeverSavings, LineResult, OptimisationReport, WarningCode } from "@/engine";

/**
 * Presentation decisions over the engine's report. Every amount shown comes straight from the
 * report; nothing here recalculates savings.
 */

/** Spec thresholds, applied to provider savings before the hypothetical commitment discount. */
export const HIGH_SAVINGS_MONTHLY_USD = 1_000;
export const LOW_SAVINGS_MONTHLY_USD = 50;

export type SavingsBand = "high" | "medium" | "low" | "efficient";

/**
 * - efficient: no line changes and no pricing lever applies
 * - low:       provider savings under $50/month
 * - high:      provider savings over $1,000/month
 * Commitment savings are excluded: they are hypothetical and Meterline-specific.
 */
export function savingsBand(report: OptimisationReport): SavingsBand {
  const monthly = report.totals.savingsMonthlyUsd.beforeCommitment;
  const nothingToDo = report.lines.every(
    (line) => line.strategy.kind === "stay" && line.savingsBeforeCommitmentMonthlyUsd <= 0,
  );
  if (nothingToDo) return "efficient";
  if (monthly < LOW_SAVINGS_MONTHLY_USD) return "low";
  if (monthly > HIGH_SAVINGS_MONTHLY_USD) return "high";
  return "medium";
}

/** Share of current spend saved by provider levers (before commitment); null when spend is 0. */
export function savingsShare(baselineUsd: number, savingsUsd: number): number | null {
  return baselineUsd > 0 ? savingsUsd / baselineUsd : null;
}

export const PROVIDER_LEVERS = ["downgrade", "routing", "caching", "batch"] as const;
export type ProviderLever = (typeof PROVIDER_LEVERS)[number];

export const LEVER_LABELS: Readonly<Record<keyof LeverSavings, { label: string; description: string }>> = {
  downgrade: { label: "Model change", description: "Moving all traffic to a cheaper model rated for the task." },
  routing: { label: "Routing", description: "Sending a hypothetical share of easy requests to a cheaper rated model." },
  caching: { label: "Prompt caching", description: "Billing the repeated prompt prefix at cache prices." },
  batch: { label: "Batch pricing", description: "Billing requests that can wait 24 hours at batch prices." },
  commitment: {
    label: "Meterline committed capacity",
    description: "A hypothetical flat 20% off list price, on top of the provider savings.",
  },
};

/** Quality-related warnings shown prominently on a line; the rest go under "Details". */
const QUALITY_CODES: ReadonlySet<WarningCode> = new Set<WarningCode>([
  "no-rated-alternatives",
  "tier-from-proxy",
  "tier-from-provider-doc",
  "current-model-context-exceeded",
  "model-change-raises-list-cost",
]);

export function splitLineWarnings(line: LineResult) {
  return {
    quality: line.warnings.filter((w) => QUALITY_CODES.has(w.code)),
    other: line.warnings.filter((w) => !QUALITY_CODES.has(w.code)),
  };
}

export function lineTitle(line: LineResult, index: number): string {
  return line.label ? line.label : `Workload ${index + 1}`;
}

const BATCH_MODE_TEXT = {
  realtime: null,
  batch: "batchable requests use batch pricing",
  "batch-with-cache": "batchable requests use batch pricing with caching",
} as const;

/** One short phrase per allocation, e.g. "100% on GPT-6.1 Terra · cache hit rate ≈ 90%". */
export function allocationSummary(allocation: LineResult["strategy"]["allocations"][number]): string[] {
  const parts: string[] = [];
  if (allocation.caching) {
    parts.push(
      `estimated cache hit rate ${Math.round(allocation.caching.estimatedHitRate * 100)}% (${allocation.caching.ttlMinutes}-minute cache${allocation.caching.ttlAssumed ? ", assumed" : ""})`,
    );
  }
  const batch = BATCH_MODE_TEXT[allocation.batchMode];
  if (batch) parts.push(batch);
  if (allocation.isLongContext) parts.push("long-context pricing");
  return parts;
}
