import {
  QUALITY_REQUIREMENT_LABELS,
  TASK_TYPE_LABELS,
  WorkloadSchema,
  tierMeetsRequirement,
  type ProviderId,
  type QualityRequirement,
  type QualityTier,
  type TaskType,
  type Workload,
  type WorkloadLine,
} from "@/domain";
import { fitsContext, priceAllocation, selectBand, type AllocationResult, type BatchSegmentMode } from "./pricing";
import {
  DEFAULT_ASSUMPTIONS,
  EngineAssumptionsSchema,
  EngineCatalogSchema,
  MONTHS_PER_YEAR,
  QualityTierTableSchema,
  type EngineAssumptions,
  type EngineCatalog,
  type EngineModel,
  type Price,
  type QualityTierEntry,
  type QualityTierTable,
  type TierBasis,
} from "./types";
import { dedupeWarnings, type EngineWarning } from "./warnings";

export class EngineInputError extends Error {
  override name = "EngineInputError";
}

// --- Result types -------------------------------------------------------------------------------

export type StrategyKind = "stay" | "downgrade" | "routing";

/** Monthly savings per lever. They sum to `baselineMonthlyUsd − optimisedAfterCommitmentMonthlyUsd`. */
export interface LeverSavings {
  downgrade: number;
  routing: number;
  caching: number;
  batch: number;
  commitment: number;
}

export interface AllocationSummary {
  providerId: ProviderId;
  modelId: string;
  displayName: string;
  share: number;
  requestsPerMonth: number;
  isLongContext: boolean;
  listMonthlyUsd: number;
  optimisedMonthlyUsd: number;
  caching: { ttlMinutes: number; ttlAssumed: boolean; estimatedHitRate: number } | null;
  batchMode: BatchSegmentMode;
}

/** Every strategy the engine compared for a line (only the cheapest is applied). */
export interface StrategySummary {
  kind: StrategyKind;
  /** Model replacing (downgrade) or sharing (routing) traffic; `null` for stay. */
  target: { providerId: ProviderId; modelId: string } | null;
  listMonthlyUsd: number;
  optimisedMonthlyUsd: number;
}

export interface ModelOptionResult {
  providerId: ProviderId;
  modelId: string;
  displayName: string;
  isCurrent: boolean;
  /** Tier for this line's task type, `null` if unrated (only possible for the current model). */
  tier: QualityTier | null;
  /** How the tier was justified; `null` if unrated. */
  tierBasis: TierBasis | null;
  /** All requests on this model at list price, before any lever. */
  listMonthlyUsd: number;
  /** After caching and batch, before commitment. */
  optimisedMonthlyUsd: number;
  savingsVsBaselineMonthlyUsd: number;
  tradeOff: string;
}

export interface LineResult {
  lineId: string;
  label?: string;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  current: { providerId: ProviderId; modelId: string; displayName: string };
  baselineMonthlyUsd: number;
  strategy: { kind: StrategyKind; allocations: AllocationSummary[] };
  optimisedBeforeCommitmentMonthlyUsd: number;
  optimisedAfterCommitmentMonthlyUsd: number;
  savingsBeforeCommitmentMonthlyUsd: number;
  savingsAfterCommitmentMonthlyUsd: number;
  leverSavingsMonthlyUsd: LeverSavings;
  /** Up to three cheapest rated alternatives meeting the line's quality requirement. */
  topOptions: ModelOptionResult[];
  /** The current model with caching and batch applied. Always present as a fallback. */
  currentOption: ModelOptionResult;
  /** All strategies compared, cheapest first. Shown for transparency; savings never combine. */
  evaluatedStrategies: StrategySummary[];
  explanation: string;
  warnings: EngineWarning[];
}

export interface MoneyPair {
  beforeCommitment: number;
  afterCommitment: number;
}

export interface OptimisationReport {
  catalogVersion: string;
  assumptions: EngineAssumptions;
  lines: LineResult[];
  totals: {
    baselineMonthlyUsd: number;
    optimisedMonthlyUsd: MoneyPair;
    savingsMonthlyUsd: MoneyPair;
    savingsAnnualUsd: MoneyPair;
    leverSavingsMonthlyUsd: LeverSavings;
  };
  warnings: EngineWarning[];
}

// --- Strategy evaluation ------------------------------------------------------------------------

interface Strategy {
  kind: StrategyKind;
  /** The non-current model for downgrade/routing. */
  target: EngineModel | null;
  allocations: AllocationResult[];
  listCostUsd: number;
  cachedCostUsd: number;
  finalCostUsd: number;
}

function evaluateStrategy(
  kind: StrategyKind,
  target: EngineModel | null,
  parts: ReadonlyArray<readonly [EngineModel, number]>,
  line: WorkloadLine,
  assumptions: EngineAssumptions,
): Strategy {
  const allocations = parts.map(([model, share]) => priceAllocation(model, share, line, assumptions));
  const sum = (pick: (a: AllocationResult) => number) => allocations.reduce((acc, a) => acc + pick(a), 0);
  return {
    kind,
    target,
    allocations,
    listCostUsd: sum((a) => a.listCostUsd),
    cachedCostUsd: sum((a) => a.cachedCostUsd),
    finalCostUsd: sum((a) => a.finalCostUsd),
  };
}

const KIND_PREFERENCE: Record<StrategyKind, number> = { stay: 0, downgrade: 1, routing: 2 };

/** Relative tolerance for treating two costs as equal when picking a strategy. */
const TIE_TOLERANCE = 1e-12;

function modelKey(model: Pick<EngineModel, "providerId" | "modelId">): string {
  return `${model.providerId}/${model.modelId}`;
}

/** Cheapest first; ties prefer less change (stay, then downgrade, then routing), then model key. */
function compareStrategies(a: Strategy, b: Strategy): number {
  const scale = Math.max(Math.abs(a.finalCostUsd), Math.abs(b.finalCostUsd), 1);
  const diff = a.finalCostUsd - b.finalCostUsd;
  if (Math.abs(diff) > TIE_TOLERANCE * scale) return diff;
  const kind = KIND_PREFERENCE[a.kind] - KIND_PREFERENCE[b.kind];
  if (kind !== 0) return kind;
  return (a.target ? modelKey(a.target) : "").localeCompare(b.target ? modelKey(b.target) : "", "en");
}

function formatPercent(fraction: number): string {
  return `${Number((fraction * 100).toFixed(2))}%`;
}

function leverPhrase(levers: LeverSavings): string {
  const parts: string[] = [];
  if (levers.caching > 0) parts.push("prompt caching");
  if (levers.batch > 0) parts.push("batch pricing");
  return parts.join(" and ");
}

type TierMap = Map<string, QualityTierEntry>;

function ratingFor(tiers: TierMap, model: EngineModel, line: WorkloadLine): QualityTierEntry | null {
  return tiers.get(`${modelKey(model)}/${line.taskType}`) ?? null;
}

const BASIS_NOTE: Record<TierBasis, string | null> = {
  benchmark: null,
  "proxy-benchmark": "rating based on a general-capability index, not a task-specific benchmark",
  "provider-doc": "rating based on the provider's own documentation",
};

function hasDerivedPrice(allocations: readonly AllocationResult[]): boolean {
  return allocations.some((a) => a.pricesUsed.some((p) => p.provenance === "derived"));
}

function tradeOffFor(
  strategy: Strategy,
  current: EngineModel,
  stay: Strategy,
  rating: QualityTierEntry | null,
  line: WorkloadLine,
): string {
  const model = strategy.allocations[0]?.model ?? current;
  if (strategy.kind === "stay") {
    return "Your current model: no migration work or quality risk.";
  }
  const parts: string[] = [`Rated ${rating?.tier ?? "unrated"} for ${TASK_TYPE_LABELS[line.taskType].toLowerCase()}`];
  const basisNote = rating ? BASIS_NOTE[rating.basis] : null;
  if (basisNote) parts.push(basisNote);
  parts.push(
    strategy.finalCostUsd < stay.finalCostUsd
      ? "cheaper than your current model with the same levers"
      : "not cheaper than your current model with the same levers",
  );
  if (model.contextWindowTokens < current.contextWindowTokens) {
    parts.push(
      `smaller context window (${model.contextWindowTokens.toLocaleString("en-US")} vs ${current.contextWindowTokens.toLocaleString("en-US")} tokens)`,
    );
  }
  if (!selectBand(model, line.avgInputTokens).band.batch) parts.push("no batch pricing");
  if (model.providerId !== current.providerId) parts.push("requires switching provider");
  if (hasDerivedPrice(strategy.allocations)) parts.push("some prices derived from a stated provider rule");
  return `${parts.join("; ")}.`;
}

function toOption(
  strategy: Strategy,
  current: EngineModel,
  stay: Strategy,
  rating: QualityTierEntry | null,
  line: WorkloadLine,
  baselineMonthlyUsd: number,
): ModelOptionResult {
  const model = strategy.allocations[0]?.model ?? current;
  return {
    providerId: model.providerId,
    modelId: model.modelId,
    displayName: model.displayName,
    isCurrent: strategy.kind === "stay",
    tier: rating?.tier ?? null,
    tierBasis: rating?.basis ?? null,
    listMonthlyUsd: strategy.listCostUsd,
    optimisedMonthlyUsd: strategy.finalCostUsd,
    savingsVsBaselineMonthlyUsd: baselineMonthlyUsd - strategy.finalCostUsd,
    tradeOff: tradeOffFor(strategy, current, stay, rating, line),
  };
}

function summariseAllocation(a: AllocationResult): AllocationSummary {
  return {
    providerId: a.model.providerId,
    modelId: a.model.modelId,
    displayName: a.model.displayName,
    share: a.share,
    requestsPerMonth: a.requests,
    isLongContext: a.isLongContext,
    listMonthlyUsd: a.listCostUsd,
    optimisedMonthlyUsd: a.finalCostUsd,
    caching: a.caching
      ? { ttlMinutes: a.caching.ttlMinutes, ttlAssumed: a.caching.ttlAssumed, estimatedHitRate: a.caching.hitRate }
      : null,
    batchMode: a.batchMode,
  };
}

function derivedPriceWarnings(allocations: readonly AllocationResult[], lineId: string): EngineWarning[] {
  const warnings: EngineWarning[] = [];
  const seen = new Set<Price>();
  for (const allocation of allocations) {
    for (const price of allocation.pricesUsed) {
      if (price.provenance !== "derived" || seen.has(price)) continue;
      seen.add(price);
      warnings.push({
        code: "derived-price",
        lineId,
        message: `${allocation.model.displayName}: $${price.usdPerMTok}/1M tokens is derived, not published — ${price.derivation} [source: ${price.sourceId}].`,
      });
    }
  }
  return warnings;
}

function assertFinite(values: Record<string, number>, lineId: string): void {
  for (const [name, value] of Object.entries(values)) {
    if (!Number.isFinite(value)) throw new EngineInputError(`Line ${lineId}: ${name} is not finite`);
  }
}

// --- Line optimisation --------------------------------------------------------------------------

function optimiseLine(
  line: WorkloadLine,
  catalog: EngineCatalog,
  tiers: TierMap,
  assumptions: EngineAssumptions,
): LineResult {
  const current = catalog.models.find(
    (model) => model.providerId === line.providerId && model.modelId === line.modelId,
  );
  if (!current) {
    throw new EngineInputError(`Line ${line.id}: model ${line.providerId}/${line.modelId} is not in the catalogue`);
  }
  const warnings: EngineWarning[] = [];
  const add = (warning: Omit<EngineWarning, "lineId">) => warnings.push({ ...warning, lineId: line.id });

  if (!fitsContext(current, line.avgInputTokens, line.avgOutputTokens)) {
    add({
      code: "current-model-context-exceeded",
      message: `${current.displayName}'s limits (${current.contextWindowTokens.toLocaleString("en-US")}-token context${current.maxOutputTokens === null ? "" : `, ${current.maxOutputTokens.toLocaleString("en-US")} output`}) are smaller than the stated average request; check the token counts. The baseline is still priced as entered.`,
    });
  }

  // Baseline: every request on the current model at list price, no levers. Taken from the
  // "stay" strategy's list cost so both are computed identically.
  const stay = evaluateStrategy("stay", null, [[current, 1]], line, assumptions);
  const baselineMonthlyUsd = stay.listCostUsd;

  // Eligibility: fits the request, rated for this task type, meets the quality requirement.
  const eligible: Array<{ model: EngineModel; rating: QualityTierEntry }> = [];
  let unrated = 0;
  let contextRejected = 0;
  for (const model of catalog.models) {
    if (model === current) continue;
    if (!fitsContext(model, line.avgInputTokens, line.avgOutputTokens)) {
      contextRejected += 1;
      continue;
    }
    const rating = ratingFor(tiers, model, line);
    if (rating === null) {
      unrated += 1;
      continue;
    }
    if (tierMeetsRequirement(rating.tier, line.qualityRequirement)) eligible.push({ model, rating });
  }

  const taskLabel = TASK_TYPE_LABELS[line.taskType].toLowerCase();
  if (eligible.length === 0) {
    add({
      code: "no-rated-alternatives",
      message: `No rated alternative meets “${QUALITY_REQUIREMENT_LABELS[line.qualityRequirement]}” for ${taskLabel} yet, so no model change is recommended.`,
    });
  }
  if (unrated > 0) {
    add({
      code: "unrated-models-excluded",
      message: `${unrated} model${unrated === 1 ? " has" : "s have"} no verified quality rating for ${taskLabel} and ${unrated === 1 ? "was" : "were"} not considered.`,
    });
  }
  if (contextRejected > 0) {
    add({
      code: "context-incompatible-models-excluded",
      message: `${contextRejected} model${contextRejected === 1 ? " was" : "s were"} excluded because the request size exceeds ${contextRejected === 1 ? "its" : "their"} context window or output limit.`,
    });
  }

  // Alternative strategies — evaluated separately, never added together.
  const downgrades = eligible.map(({ model }) =>
    evaluateStrategy("downgrade", model, [[model, 1]], line, assumptions),
  );
  const routingAllowed = line.qualityRequirement !== "must_stay_frontier";
  if (!routingAllowed && eligible.length > 0) {
    add({
      code: "routing-disabled-frontier",
      message: "Routing is disabled because this workload must stay on a frontier model.",
    });
  }
  const routings = routingAllowed
    ? eligible.map(({ model }) =>
        evaluateStrategy(
          "routing",
          model,
          [
            [current, 1 - assumptions.routingShare],
            [model, assumptions.routingShare],
          ],
          line,
          assumptions,
        ),
      )
    : [];

  const ranked = [stay, ...downgrades, ...routings].sort(compareStrategies);
  const chosen = ranked[0] ?? stay;

  // Lever decomposition (telescoping, so the parts reconcile with the total exactly).
  const modelChange = baselineMonthlyUsd - chosen.listCostUsd;
  const commitment = chosen.finalCostUsd * assumptions.commitmentDiscount;
  const levers: LeverSavings = {
    downgrade: chosen.kind === "downgrade" ? modelChange : 0,
    routing: chosen.kind === "routing" ? modelChange : 0,
    caching: chosen.listCostUsd - chosen.cachedCostUsd,
    batch: chosen.cachedCostUsd - chosen.finalCostUsd,
    commitment,
  };
  const optimisedAfter = chosen.finalCostUsd - commitment;

  if (chosen.kind !== "stay" && modelChange < 0) {
    add({
      code: "model-change-raises-list-cost",
      message: "The recommended model has a higher list price, but its caching and batch pricing make it cheaper overall.",
    });
  }

  for (const allocation of chosen.allocations) {
    for (const note of allocation.notes) add(note);
  }
  warnings.push(...derivedPriceWarnings(chosen.allocations, line.id));

  // Options: top three rated alternatives by optimised cost; the current model is always offered.
  const ratingByKey = new Map(eligible.map(({ model, rating }) => [modelKey(model), rating] as const));
  const chosenRating = chosen.target ? ratingByKey.get(modelKey(chosen.target)) : undefined;
  if (chosen.target && chosenRating?.basis === "proxy-benchmark") {
    add({
      code: "tier-from-proxy",
      message: `${chosen.target.displayName}'s ${taskLabel} rating comes from a general-capability index, not a ${taskLabel}-specific benchmark. Test it on your own prompts before switching.`,
    });
  }
  if (chosen.target && chosenRating?.basis === "provider-doc") {
    add({
      code: "tier-from-provider-doc",
      message: `${chosen.target.displayName}'s ${taskLabel} rating comes from the provider's own documentation, not an independent benchmark.`,
    });
  }
  const topOptions = [...downgrades]
    .sort(compareStrategies)
    .slice(0, 3)
    .map((strategy) =>
      toOption(
        strategy,
        current,
        stay,
        strategy.target ? (ratingByKey.get(modelKey(strategy.target)) ?? null) : null,
        line,
        baselineMonthlyUsd,
      ),
    );
  const currentOption = toOption(stay, current, stay, ratingFor(tiers, current, line), line, baselineMonthlyUsd);

  const result: LineResult = {
    lineId: line.id,
    ...(line.label ? { label: line.label } : {}),
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    current: { providerId: current.providerId, modelId: current.modelId, displayName: current.displayName },
    baselineMonthlyUsd,
    strategy: { kind: chosen.kind, allocations: chosen.allocations.map(summariseAllocation) },
    optimisedBeforeCommitmentMonthlyUsd: chosen.finalCostUsd,
    optimisedAfterCommitmentMonthlyUsd: optimisedAfter,
    savingsBeforeCommitmentMonthlyUsd: baselineMonthlyUsd - chosen.finalCostUsd,
    savingsAfterCommitmentMonthlyUsd: baselineMonthlyUsd - optimisedAfter,
    leverSavingsMonthlyUsd: levers,
    topOptions,
    currentOption,
    evaluatedStrategies: ranked.map((strategy) => ({
      kind: strategy.kind,
      target: strategy.target
        ? { providerId: strategy.target.providerId, modelId: strategy.target.modelId }
        : null,
      listMonthlyUsd: strategy.listCostUsd,
      optimisedMonthlyUsd: strategy.finalCostUsd,
    })),
    explanation: explain(chosen, current, levers, line, ratingByKey, assumptions, eligible.length),
    warnings: dedupeWarnings(warnings),
  };
  assertFinite(
    {
      baseline: result.baselineMonthlyUsd,
      optimised: result.optimisedBeforeCommitmentMonthlyUsd,
      ...levers,
    },
    line.id,
  );
  return result;
}

function explain(
  chosen: Strategy,
  current: EngineModel,
  levers: LeverSavings,
  line: WorkloadLine,
  ratingByKey: TierMap,
  assumptions: EngineAssumptions,
  eligibleCount: number,
): string {
  const leverText = leverPhrase(levers);
  const task = TASK_TYPE_LABELS[line.taskType].toLowerCase();
  const requirement = QUALITY_REQUIREMENT_LABELS[line.qualityRequirement];
  const target = chosen.target;
  const tier = target ? ratingByKey.get(modelKey(target))?.tier : undefined;

  if (chosen.kind === "downgrade" && target) {
    return `Switch to ${target.displayName}, rated ${tier} for ${task}, which meets “${requirement}”${leverText ? `, and apply ${leverText}` : ""}.`;
  }
  if (chosen.kind === "routing" && target) {
    return `Send a hypothetical ${formatPercent(assumptions.routingShare)} of easy requests to ${target.displayName} (rated ${tier} for ${task}) and keep the rest on ${current.displayName}${leverText ? `, with ${leverText}` : ""}.`;
  }
  const why = eligibleCount === 0 ? "no rated alternative is available yet" : "no rated alternative is cheaper";
  return leverText
    ? `Keep ${current.displayName} and apply ${leverText}; ${why}.`
    : `Keep ${current.displayName} as it is; ${why} and no pricing lever lowers the cost.`;
}

// --- Public entry point -------------------------------------------------------------------------

/**
 * Deterministic cost optimisation for a whole workload. Pure: no I/O, no clock, no randomness.
 * Inputs are validated; invalid inputs throw (ZodError or EngineInputError).
 */
export function optimiseWorkload(
  workload: Workload,
  catalog: EngineCatalog,
  tiers: QualityTierTable,
  assumptionsInput: EngineAssumptions = DEFAULT_ASSUMPTIONS,
): OptimisationReport {
  const validWorkload = WorkloadSchema.parse(workload);
  const validCatalog = EngineCatalogSchema.parse(catalog);
  const validTiers = QualityTierTableSchema.parse(tiers);
  const assumptions = EngineAssumptionsSchema.parse(assumptionsInput);

  const tierMap: TierMap = new Map(
    validTiers.map((row) => [`${row.providerId}/${row.modelId}/${row.taskType}`, row] as const),
  );
  const lines = validWorkload.lines.map((line) => optimiseLine(line, validCatalog, tierMap, assumptions));

  const sum = (pick: (line: LineResult) => number) => lines.reduce((acc, line) => acc + pick(line), 0);
  const leverTotal = (key: keyof LeverSavings) => sum((line) => line.leverSavingsMonthlyUsd[key]);
  const savingsBefore = sum((line) => line.savingsBeforeCommitmentMonthlyUsd);
  const savingsAfter = sum((line) => line.savingsAfterCommitmentMonthlyUsd);

  const anyCaching = lines.some((line) => line.strategy.allocations.some((a) => a.caching !== null));
  const reportWarnings: EngineWarning[] = [
    {
      code: "baseline-assumes-no-levers",
      message: "Current spend is estimated at list price with no caching or batch. If you already use them, your real bill and potential savings are lower.",
    },
    {
      code: "commitment-hypothetical",
      message: `Meterline's committed-capacity discount is a hypothetical flat ${formatPercent(assumptions.commitmentDiscount)} off list price, shown separately from pricing-lever savings.`,
    },
  ];
  if (anyCaching) {
    reportWarnings.push({
      code: "cache-hits-estimated",
      message: `Caching savings use estimated hit rates (evenly spread traffic, one shared prefix, capped at ${formatPercent(assumptions.cacheHitRateCap)}). They are not guaranteed.`,
    });
  }
  if (lines.some((line) => line.strategy.kind === "routing")) {
    reportWarnings.push({
      code: "routing-share-hypothetical",
      message: `Routing assumes a hypothetical ${formatPercent(assumptions.routingShare)} of requests are easy enough to route. This is not measured from your traffic.`,
    });
  }

  return {
    catalogVersion: validCatalog.version,
    assumptions,
    lines,
    totals: {
      baselineMonthlyUsd: sum((line) => line.baselineMonthlyUsd),
      optimisedMonthlyUsd: {
        beforeCommitment: sum((line) => line.optimisedBeforeCommitmentMonthlyUsd),
        afterCommitment: sum((line) => line.optimisedAfterCommitmentMonthlyUsd),
      },
      savingsMonthlyUsd: { beforeCommitment: savingsBefore, afterCommitment: savingsAfter },
      savingsAnnualUsd: {
        beforeCommitment: savingsBefore * MONTHS_PER_YEAR,
        afterCommitment: savingsAfter * MONTHS_PER_YEAR,
      },
      leverSavingsMonthlyUsd: {
        downgrade: leverTotal("downgrade"),
        routing: leverTotal("routing"),
        caching: leverTotal("caching"),
        batch: leverTotal("batch"),
        commitment: leverTotal("commitment"),
      },
    },
    warnings: reportWarnings,
  };
}
