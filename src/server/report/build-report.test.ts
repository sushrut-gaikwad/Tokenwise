import { describe, expect, it } from "vitest";
import rawCatalog from "@/data/pricing-catalog.json";
import { optimiseWorkload } from "@/engine";
import {
  PRODUCTION_CATALOG,
  PRODUCTION_PRICING_SOURCES,
  PRODUCTION_QUALITY_TIERS,
  PRODUCTION_RATING_SOURCES,
} from "@/engine/production-inputs";
import { buildReport } from "./build-report";

const INPUTS = {
  catalog: PRODUCTION_CATALOG,
  tiers: PRODUCTION_QUALITY_TIERS,
  pricingSources: PRODUCTION_PRICING_SOURCES,
  ratingSources: PRODUCTION_RATING_SOURCES,
};

const workload = {
  lines: [
    {
      id: "line-1",
      label: "Support bot",
      providerId: "openai",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 40_000,
      avgInputTokens: 3_000,
      avgOutputTokens: 400,
      taskType: "chat",
      qualityRequirement: "good_enough",
      cacheablePrefixShare: 0.6,
      batchableShare: 0,
    },
  ],
};

describe("buildReport", () => {
  it("returns exactly the engine's report, unchanged", () => {
    const result = buildReport(workload, INPUTS);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const direct = optimiseWorkload(workload as Parameters<typeof optimiseWorkload>[0], PRODUCTION_CATALOG, PRODUCTION_QUALITY_TIERS);
    expect(result.payload.report).toEqual(direct);
  });

  it("lists a source with URL and check date for every model shown", () => {
    const result = buildReport(workload, INPUTS);
    if (!result.ok) throw new Error("expected ok");
    const { report, sources } = result.payload;
    const line = report.lines[0];
    const shown = new Set([line?.current.displayName, ...(line?.topOptions.map((o) => o.displayName) ?? [])]);
    const priced = new Set(sources.pricing.flatMap((s) => s.models));
    for (const name of shown) expect(priced.has(name ?? "")).toBe(true);
    for (const source of sources.pricing) {
      const raw = (rawCatalog.sources as Record<string, { url: string; checkedOn: string }>)[source.id];
      expect(source.url).toBe(raw?.url);
      expect(source.checkedOn).toBe(raw?.checkedOn);
    }
    // Every rated option has at least one rating source.
    const ratedOptions = line?.topOptions.filter((o) => o.tier !== null) ?? [];
    if (ratedOptions.length > 0) expect(sources.ratings.length).toBeGreaterThan(0);
  });

  it("rejects invalid workloads and unknown models", () => {
    expect(buildReport({ lines: [] }, INPUTS)).toMatchObject({ ok: false, status: 400 });
    expect(buildReport({ ...workload, lines: [{ ...workload.lines[0], requestsPerMonth: -1 }] }, INPUTS)).toMatchObject({ ok: false });
    expect(buildReport({ lines: [{ ...workload.lines[0], modelId: "not-a-model" }] }, INPUTS)).toMatchObject({
      ok: false,
      message: expect.stringContaining("catalogue"),
    });
  });
});
