import { ImageResponse } from "next/og";
import { loadPublicReport } from "./load-public-report";
import { shareSummary, type ShareSummary } from "./share-content";

/**
 * Social card for a shared report (Open Graph and X). Shows only totals from the saved report:
 * annual savings and the reduction against current spend. Unknown ids get a generic card, so
 * the image never reveals whether a report exists.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;

const TEAL = "#115e59";

function Card({ summary }: { summary: ShareSummary | null }) {
  const headline = !summary
    ? "What does your LLM workload really cost?"
    : summary.efficient
      ? "Already efficient"
      : `Save ${summary.annualSavings} a year`;
  const sub = !summary
    ? "Compare models, caching and batch pricing in minutes."
    : summary.efficient
      ? `No cheaper rated model or pricing lever found. Current spend ${summary.currentMonthly} a month.`
      : `From ${summary.currentMonthly} to ${summary.optimisedMonthly} a month.`;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px",
        background: "#f8fafc",
        color: "#18181b",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", fontSize: 34, fontWeight: 700, color: TEAL, letterSpacing: 2 }}>
        TOKENWISE
        <span style={{ marginLeft: 20, fontSize: 28, fontWeight: 400, color: "#3f3f46", letterSpacing: 0 }}>LLM cost report</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.05, color: "#09090b" }}>{headline}</div>
        {summary && !summary.efficient && summary.reduction ? (
          <div style={{ display: "flex", marginTop: 24 }}>
            <div
              style={{
                display: "flex",
                fontSize: 44,
                fontWeight: 700,
                color: "#ffffff",
                background: TEAL,
                borderRadius: 12,
                padding: "8px 24px",
              }}
            >
              {`−${summary.reduction} LLM costs`}
            </div>
          </div>
        ) : null}
        <div style={{ display: "flex", marginTop: 28, fontSize: 34, color: "#3f3f46" }}>{sub}</div>
      </div>
      <div style={{ display: "flex", fontSize: 24, color: "#52525b" }}>
        Estimate at list prices, before any committed-capacity discount.
      </div>
    </div>
  );
}

export async function renderReportImage(params: Promise<{ id: string }>): Promise<ImageResponse> {
  const { id } = await params;
  const loaded = await loadPublicReport(id);
  const summary = loaded.status === "ok" ? shareSummary(loaded.report.report) : null;
  return new ImageResponse(<Card summary={summary} />, { ...OG_SIZE });
}
