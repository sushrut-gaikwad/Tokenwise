export * from "./types";
export * from "./warnings";
export { normaliseCatalog } from "./catalog-adapter";
export { normaliseQualityTiers, TierAdapterError } from "./tier-adapter";
export {
  estimateCacheHitRate,
  fitsContext,
  priceAllocation,
  quoteCachedRequest,
  selectBand,
  type AllocationResult,
  type BatchSegmentMode,
  type CacheQuote,
  type LineShape,
} from "./pricing";
export * from "./optimise";
export * from "./report-sources";
