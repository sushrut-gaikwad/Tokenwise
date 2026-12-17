import { z } from "zod";
import { QualityTierSchema, TASK_TYPES, type TaskType } from "@/domain";
import {
  QualityTierTableSchema,
  TierBasisSchema,
  type EngineCatalog,
  type QualityTierEntry,
  type QualityTierTable,
} from "./types";

/**
 * Normalises `src/data/quality-tiers.json` (documented in MODEL_TIERS.md) into the engine's
 * `QualityTierTable`.
 *
 * - `tier: null` (basis "unknown") means not enough evidence: the placement is dropped, so the
 *   model is never eligible for that task.
 * - Every kept placement must cite at least one source listed in the file.
 * - Placements must refer to models in the pricing catalogue, and the tiers must have been rated
 *   against the same catalogue version.
 */

const RawRatingSchema = z.object({
  tier: QualityTierSchema.nullable(),
  basis: z.union([TierBasisSchema, z.literal("unknown")]),
  evidence: z.array(z.object({ source: z.string().min(1) })),
});

const RawTiersSchema = z.object({
  pricingCatalogVersion: z.string().min(1),
  sources: z.record(z.string(), z.object({ url: z.url() })),
  placements: z.array(
    z.object({
      providerId: z.string(),
      modelId: z.string(),
      ratings: z.record(z.string(), RawRatingSchema),
    }),
  ),
});

export class TierAdapterError extends Error {
  override name = "TierAdapterError";
}

export function normaliseQualityTiers(rawTiers: unknown, catalog: EngineCatalog): QualityTierTable {
  const raw = RawTiersSchema.parse(rawTiers);
  if (raw.pricingCatalogVersion !== catalog.version) {
    throw new TierAdapterError(
      `Quality tiers were rated against pricing catalogue ${raw.pricingCatalogVersion}, but the engine uses ${catalog.version}`,
    );
  }
  const catalogued = new Set(catalog.models.map((m) => `${m.providerId}/${m.modelId}`));
  const entries: QualityTierEntry[] = [];

  for (const placement of raw.placements) {
    const key = `${placement.providerId}/${placement.modelId}`;
    if (!catalogued.has(key)) throw new TierAdapterError(`Rated model ${key} is not in the pricing catalogue`);

    for (const [taskType, rating] of Object.entries(placement.ratings)) {
      if (!(TASK_TYPES as readonly string[]).includes(taskType)) {
        throw new TierAdapterError(`${key}: unknown task type "${taskType}"`);
      }
      if (rating.tier === null || rating.basis === "unknown") {
        if (rating.tier !== null || rating.basis !== "unknown") {
          throw new TierAdapterError(`${key}/${taskType}: tier and basis disagree about being unknown`);
        }
        continue; // Unknown → not eligible.
      }
      const sourceUrls = rating.evidence.map((item) => {
        const source = raw.sources[item.source];
        if (!source) throw new TierAdapterError(`${key}/${taskType}: unknown source "${item.source}"`);
        return source.url;
      });
      if (sourceUrls.length === 0) throw new TierAdapterError(`${key}/${taskType}: rated without evidence`);
      entries.push({
        providerId: placement.providerId as QualityTierEntry["providerId"],
        modelId: placement.modelId,
        taskType: taskType as TaskType,
        tier: rating.tier,
        basis: rating.basis,
        sourceUrls: [...new Set(sourceUrls)],
      });
    }
  }
  // Re-validates provider ids, model ids, URLs, duplicates and the provider-doc → basic rule.
  return QualityTierTableSchema.parse(entries);
}
