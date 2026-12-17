import pricingCatalog from "@/data/pricing-catalog.json";
import qualityTiers from "@/data/quality-tiers.json";
import { normaliseCatalog } from "./catalog-adapter";
import { normaliseQualityTiers } from "./tier-adapter";
import type { EngineCatalog, QualityTierTable } from "./types";

/** The source-cited pricing catalogue, normalised for the engine. Throws at load if malformed. */
export const PRODUCTION_CATALOG: EngineCatalog = normaliseCatalog(pricingCatalog);

/**
 * Source-cited quality placements per model and task type (see MODEL_TIERS.md). Unknown
 * placements are dropped, so those models are never recommended for that task. Throws at load
 * if the file is malformed or was rated against a different pricing catalogue version.
 */
export const PRODUCTION_QUALITY_TIERS: QualityTierTable = normaliseQualityTiers(qualityTiers, PRODUCTION_CATALOG);
