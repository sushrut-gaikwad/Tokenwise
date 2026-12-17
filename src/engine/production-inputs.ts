import pricingCatalog from "@/data/pricing-catalog.json";
import { normaliseCatalog } from "./catalog-adapter";
import type { EngineCatalog, QualityTierTable } from "./types";

/** The source-cited pricing catalogue, normalised for the engine. Throws at load if malformed. */
export const PRODUCTION_CATALOG: EngineCatalog = normaliseCatalog(pricingCatalog);

/**
 * Verified quality placements per model and task type.
 *
 * TODO(source): intentionally empty until MODEL_TIERS.md has a public benchmark, leaderboard or
 * provider-doc citation for each placement. While empty, the engine reports that no rated
 * alternatives exist and recommends only caching, batch and commitment on the current model.
 */
export const PRODUCTION_QUALITY_TIERS: QualityTierTable = [];
