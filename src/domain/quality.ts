import { z } from "zod";

/** What the user asks for on a workload line. */
export const QUALITY_REQUIREMENTS = [
  "must_stay_frontier",
  "good_enough",
  "cheapest_that_works",
] as const;

export const QualityRequirementSchema = z.enum(QUALITY_REQUIREMENTS);
export type QualityRequirement = z.infer<typeof QualityRequirementSchema>;

export const QUALITY_REQUIREMENT_LABELS: Readonly<Record<QualityRequirement, string>> = {
  must_stay_frontier: "Must stay frontier",
  good_enough: "Good enough is fine",
  cheapest_that_works: "Cheapest that works",
};

/**
 * Where a model sits for a given task type. Placements live in `src/data` and must each cite a
 * source in MODEL_TIERS.md. Ordered best → most basic.
 */
export const QUALITY_TIERS = ["frontier", "strong", "basic"] as const;

export const QualityTierSchema = z.enum(QUALITY_TIERS);
export type QualityTier = z.infer<typeof QualityTierSchema>;

/** Lowest tier that satisfies each requirement. */
export const MINIMUM_TIER_FOR_REQUIREMENT: Readonly<Record<QualityRequirement, QualityTier>> = {
  must_stay_frontier: "frontier",
  good_enough: "strong",
  cheapest_that_works: "basic",
};

/** True when a model at `tier` is acceptable for `requirement`. */
export function tierMeetsRequirement(tier: QualityTier, requirement: QualityRequirement): boolean {
  const minimum = MINIMUM_TIER_FOR_REQUIREMENT[requirement];
  // Lower index = higher quality.
  return QUALITY_TIERS.indexOf(tier) <= QUALITY_TIERS.indexOf(minimum);
}
