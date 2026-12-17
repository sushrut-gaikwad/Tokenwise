/** Structured notes attached to results so the UI can show caveats next to the numbers. */
export const WARNING_CODES = [
  // Report-wide assumptions
  "baseline-assumes-no-levers",
  "cache-hits-estimated",
  "routing-share-hypothetical",
  "commitment-hypothetical",
  // Line-level
  "current-model-context-exceeded",
  "no-rated-alternatives",
  "unrated-models-excluded",
  "context-incompatible-models-excluded",
  "routing-disabled-frontier",
  "tier-from-proxy",
  "tier-from-provider-doc",
  "model-change-raises-list-cost",
  "long-context-band",
  "lever-unavailable-long-context",
  "cache-below-minimum",
  "cache-minimum-conservative",
  "cache-not-cost-effective",
  "cache-best-effort",
  "cache-ttl-assumed",
  "cache-write-price-not-stated",
  "batch-unavailable",
  "batch-cache-not-stacked",
  "derived-price",
] as const;

export type WarningCode = (typeof WARNING_CODES)[number];

export interface EngineWarning {
  code: WarningCode;
  message: string;
  /** Set for line-level warnings. */
  lineId?: string;
}

export function dedupeWarnings(warnings: readonly EngineWarning[]): EngineWarning[] {
  const seen = new Set<string>();
  return warnings.filter((warning) => {
    const key = `${warning.lineId ?? ""}|${warning.code}|${warning.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
