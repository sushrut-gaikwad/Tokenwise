import { z } from "zod";
import pricingCatalog from "@/data/pricing-catalog.json";
import qualityTiers from "@/data/quality-tiers.json";
import { normaliseCatalog } from "./catalog-adapter";
import { normaliseQualityTiers } from "./tier-adapter";
import type { SourceInfo } from "./report-sources";
import type { EngineCatalog, QualityTierTable } from "./types";

/** The source-cited pricing catalogue, normalised for the engine. Throws at load if malformed. */
export const PRODUCTION_CATALOG: EngineCatalog = normaliseCatalog(pricingCatalog);

/**
 * Source-cited quality placements per model and task type (see MODEL_TIERS.md). Unknown
 * placements are dropped, so those models are never recommended for that task. Throws at load
 * if the file is malformed or was rated against a different pricing catalogue version.
 */
export const PRODUCTION_QUALITY_TIERS: QualityTierTable = normaliseQualityTiers(qualityTiers, PRODUCTION_CATALOG);

const SourceMapSchema = z.record(z.string(), z.object({ url: z.url(), checkedOn: z.iso.date() }));

/** Pricing source id → official URL and check date (PRICING_SOURCES.md). */
export const PRODUCTION_PRICING_SOURCES: Readonly<Record<string, SourceInfo>> = SourceMapSchema.parse(
  pricingCatalog.sources,
);

/** Rating source id → benchmark/leaderboard/doc URL and check date (MODEL_TIERS.md). */
export const PRODUCTION_RATING_SOURCES: Readonly<Record<string, SourceInfo>> = SourceMapSchema.parse(
  qualityTiers.sources,
);
