import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResultsView } from "@/components/results/ResultsView";
import {
  PRODUCTION_CATALOG,
  PRODUCTION_PRICING_SOURCES,
  PRODUCTION_QUALITY_TIERS,
  PRODUCTION_RATING_SOURCES,
} from "@/engine/production-inputs";
import { buildReport } from "@/server/report/build-report";
import type { ReportStore } from "@/server/reports/report-store";
import { getPublicReport, REPORT_SCHEMA_VERSION } from "@/server/reports/service";
import { buildReportMetadata, shareDescription, shareSummary, shareTitle } from "./share-content";

/**
 * Public data sanitisation for shared reports. The worst case is simulated: a stored row that
 * (unlike anything createReport writes) still carries free-text labels with an email address and
 * a company name. None of it may reach the public object, the rendered HTML, the metadata or
 * the social card text.
 */

const INPUTS = {
  catalog: PRODUCTION_CATALOG,
  tiers: PRODUCTION_QUALITY_TIERS,
  pricingSources: PRODUCTION_PRICING_SOURCES,
  ratingSources: PRODUCTION_RATING_SOURCES,
};

const PRIVATE = ["jane.doe@acme-secret.com", "Acme Secret Corp", "our confidential support bot"];
const ID = "AbCdEfGhIjKlMnOpQrStUv";

const workload = {
  lines: [
    {
      id: "line-1",
      label: `${PRIVATE[2]} for ${PRIVATE[1]} (${PRIVATE[0]})`.slice(0, 80),
      providerId: "openai",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 400_000,
      avgInputTokens: 3_000,
      avgOutputTokens: 400,
      taskType: "chat",
      qualityRequirement: "good_enough",
      cacheablePrefixShare: 0.6,
      batchableShare: 0.3,
    },
  ],
};

/** A store holding one tampered row with private text in both the workload and the result. */
function tamperedStore(): ReportStore {
  const built = buildReport(workload, INPUTS);
  if (!built.ok) throw new Error("engine failed");
  const row = {
    id: ID,
    schema_version: REPORT_SCHEMA_VERSION,
    workload,
    result: JSON.parse(JSON.stringify(built.payload)) as unknown,
    pricing_catalog_version: PRODUCTION_CATALOG.version,
    created_at: "2026-12-19T10:00:00.000Z",
  };
  return {
    insertReport: async () => {},
    findReport: async (id) => (id === ID ? row : null),
  };
}

const expectNoPrivateText = (text: string) => {
  for (const value of PRIVATE) expect(text.toLowerCase()).not.toContain(value.toLowerCase());
  expect(text).not.toMatch(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
};

describe("public report sanitisation", () => {
  it("the stored row really does contain the private text (test precondition)", async () => {
    const row = await tamperedStore().findReport(ID);
    expect(JSON.stringify(row)).toContain(PRIVATE[1]);
  });

  it("strips free text from the public object, and exposes only the allowed fields", async () => {
    const report = await getPublicReport(ID, tamperedStore());
    expect(report).not.toBeNull();
    expect(Object.keys(report ?? {}).sort()).toEqual(
      ["createdAt", "id", "pricingCatalogVersion", "report", "sources", "workload"].sort(),
    );
    expectNoPrivateText(JSON.stringify(report));
  });

  it("renders the dashboard HTML (including client islands' props) without private text", async () => {
    const report = await getPublicReport(ID, tamperedStore());
    if (!report) throw new Error("expected a report");
    const html = renderToString(
      <ResultsView
        payload={{ report: report.report, sources: report.sources }}
        source={{ reportId: report.id }}
        heading="LLM cost report"
        description="Saved"
        focusOnMount={false}
        shareUrl={`https://tokenwise.example.com/report/${report.id}`}
      />,
    );
    expect(html).toContain("Annual savings");
    expect(html).toContain(shareSummary(report.report).annualSavings);
    expect(html).toContain(`https://tokenwise.example.com/report/${ID}`);
    expectNoPrivateText(html.replace(/https:\/\/tokenwise\.example\.com\/report\/[A-Za-z0-9_-]+/g, ""));
  });

  it("builds metadata and social-card text from totals only", async () => {
    const report = await getPublicReport(ID, tamperedStore());
    if (!report) throw new Error("expected a report");
    // Even the unsanitised engine output can't leak through: only totals are read.
    const raw = buildReport(workload, INPUTS);
    if (!raw.ok) throw new Error("engine failed");
    for (const r of [report.report, raw.payload.report]) {
      const summary = shareSummary(r);
      expectNoPrivateText(JSON.stringify(buildReportMetadata(ID, r)));
      expectNoPrivateText(shareTitle(summary) + shareDescription(summary));
    }
  });
});

describe("report metadata", () => {
  it("has a canonical URL, Open Graph fields and an X large-image card", async () => {
    const report = await getPublicReport(ID, tamperedStore());
    if (!report) throw new Error("expected a report");
    const summary = shareSummary(report.report);
    const metadata = buildReportMetadata(ID, report.report);

    expect(summary.efficient).toBe(false);
    expect(summary.reduction).toMatch(/%$/);
    expect(metadata.title).toContain(summary.annualSavings);
    expect(metadata.title).toContain(summary.reduction as string);
    expect(metadata.alternates?.canonical).toBe(`/report/${ID}`);
    expect(metadata.openGraph).toMatchObject({ url: `/report/${ID}`, siteName: "TokenWise", type: "article" });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
    expect(metadata.robots).toMatchObject({ index: false });
  });

  it("marks missing or invalid reports as not found and not indexable", async () => {
    expect(await getPublicReport("../../etc/passwd", tamperedStore())).toBeNull();
    expect(await getPublicReport("AAAAAAAAAAAAAAAAAAAAAA", tamperedStore())).toBeNull();
    const metadata = buildReportMetadata("nope", null);
    expect(metadata.title).toMatch(/not found/i);
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
    expect(metadata.openGraph).toBeUndefined();
  });
});
