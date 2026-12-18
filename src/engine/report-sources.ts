import type { OptimisationReport } from "./optimise";
import type { EngineCatalog, EngineModel, PriceBand, QualityTierTable } from "./types";

/**
 * Collects the sources behind a report so the results page can show where every price and
 * rating came from. Pure: reads the report, the catalogue and the tier table, computes nothing
 * about savings.
 */

export interface SourceInfo {
  url: string;
  checkedOn: string;
}

export interface PricingSourceRef extends SourceInfo {
  id: string;
  /** Display names of the models in this report priced from this source. */
  models: string[];
}

export interface RatingSourceRef extends SourceInfo {
  /** e.g. "GPT-6.1 Terra: chat (strong)". */
  ratings: string[];
}

export interface ReportSources {
  pricing: PricingSourceRef[];
  ratings: RatingSourceRef[];
}

export interface ReportPayload {
  report: OptimisationReport;
  sources: ReportSources;
}

function bandSourceIds(band: PriceBand): string[] {
  const ids = [band.input.sourceId, band.output.sourceId];
  for (const cache of [band.cache, band.batchCache]) {
    if (!cache) continue;
    ids.push(cache.read.sourceId);
    for (const write of cache.writes) {
      ids.push(write.charge.type === "price" ? write.charge.price.sourceId : write.charge.sourceId);
    }
  }
  if (band.batch) ids.push(band.batch.input.sourceId, band.batch.output.sourceId);
  return ids;
}

function modelSourceIds(model: EngineModel): string[] {
  const ids = bandSourceIds(model.standard);
  if (model.longContext) ids.push(model.longContext.sourceId, ...bandSourceIds(model.longContext.band));
  return ids;
}

const key = (providerId: string, modelId: string) => `${providerId}/${modelId}`;

export function collectReportSources(
  report: OptimisationReport,
  catalog: EngineCatalog,
  tiers: QualityTierTable,
  pricingSources: Readonly<Record<string, SourceInfo>>,
  ratingSources: Readonly<Record<string, SourceInfo>>,
): ReportSources {
  const modelsByKey = new Map(catalog.models.map((m) => [key(m.providerId, m.modelId), m] as const));

  // Every model the report mentions: current, recommended allocations and listed options.
  const involved = new Map<string, EngineModel>();
  const ratingLines: Array<{ model: EngineModel; taskType: string }> = [];
  report.lines.forEach((line, index) => {
    const refs = [
      line.current,
      ...line.strategy.allocations,
      ...line.topOptions.filter((o) => !o.isCurrent),
    ];
    for (const ref of refs) {
      const model = modelsByKey.get(key(ref.providerId, ref.modelId));
      if (model) involved.set(key(model.providerId, model.modelId), model);
    }
    for (const option of [line.currentOption, ...line.topOptions]) {
      const model = modelsByKey.get(key(option.providerId, option.modelId));
      if (model && option.tier) ratingLines.push({ model, taskType: taskTypeOf(report, index) });
    }
  });

  const pricing = new Map<string, PricingSourceRef>();
  for (const model of involved.values()) {
    for (const id of modelSourceIds(model)) {
      const info = pricingSources[id];
      if (!info) continue;
      const ref = pricing.get(id) ?? { id, url: info.url, checkedOn: info.checkedOn, models: [] };
      if (!ref.models.includes(model.displayName)) ref.models.push(model.displayName);
      pricing.set(id, ref);
    }
  }

  const ratings = new Map<string, RatingSourceRef>();
  const urlInfo = new Map(Object.values(ratingSources).map((s) => [s.url, s] as const));
  for (const { model, taskType } of ratingLines) {
    const entry = tiers.find(
      (t) => t.providerId === model.providerId && t.modelId === model.modelId && t.taskType === taskType,
    );
    if (!entry) continue;
    for (const url of entry.sourceUrls) {
      const ref = ratings.get(url) ?? { url, checkedOn: urlInfo.get(url)?.checkedOn ?? "", ratings: [] };
      const label = `${model.displayName}: ${taskType.replaceAll("_", " ")} (${entry.tier})`;
      if (!ref.ratings.includes(label)) ref.ratings.push(label);
      ratings.set(url, ref);
    }
  }

  const byId = (a: { url: string }, b: { url: string }) => a.url.localeCompare(b.url, "en");
  return { pricing: [...pricing.values()].sort(byId), ratings: [...ratings.values()].sort(byId) };
}

/** The task type of a report line, read from the evaluated rating context. */
function taskTypeOf(report: OptimisationReport, index: number): string {
  return report.lines[index]?.taskType ?? "";
}
