import type { Metadata } from "next";
import { reportPath } from "@/domain";
import type { OptimisationReport } from "@/engine";
import { formatPercent, formatUsd } from "@/components/results/format";
import { savingsBand, savingsShare } from "@/components/results/view-model";

/**
 * Text for a shared report's metadata and Open Graph image. Pure, and built only from the
 * report's totals (public, server-computed figures), so nothing private can reach a social card.
 * The figures are the same ones the dashboard headline shows: provider savings before the
 * hypothetical Meterline discount.
 */

export const SITE_NAME = "TokenWise";

export interface ShareSummary {
  /** e.g. "$360,957 a year". */
  annualSavings: string;
  /** e.g. "98.9%", or null when current spend is zero. */
  reduction: string | null;
  currentMonthly: string;
  optimisedMonthly: string;
  /** True when there is nothing meaningful to save. */
  efficient: boolean;
}

export function shareSummary(report: OptimisationReport): ShareSummary {
  const t = report.totals;
  const share = savingsShare(t.baselineMonthlyUsd, t.savingsMonthlyUsd.beforeCommitment);
  const band = savingsBand(report);
  return {
    annualSavings: formatUsd(t.savingsAnnualUsd.beforeCommitment),
    reduction: share === null ? null : formatPercent(share),
    currentMonthly: formatUsd(t.baselineMonthlyUsd),
    optimisedMonthly: formatUsd(t.optimisedMonthlyUsd.beforeCommitment),
    efficient: band === "efficient" || t.savingsMonthlyUsd.beforeCommitment <= 0,
  };
}

export function shareTitle(summary: ShareSummary): string {
  if (summary.efficient) return "This LLM workload is already efficient";
  return summary.reduction
    ? `Save ${summary.annualSavings} a year (${summary.reduction}) on LLM costs`
    : `Save ${summary.annualSavings} a year on LLM costs`;
}

export function shareDescription(summary: ShareSummary): string {
  if (summary.efficient) {
    return `TokenWise found no cheaper rated model or pricing lever for this workload. Current spend: ${summary.currentMonthly} a month at list prices.`;
  }
  return `TokenWise estimate: ${summary.currentMonthly} a month at list prices could drop to ${summary.optimisedMonthly} with cheaper rated models, prompt caching and batch pricing.`;
}

export const OG_IMAGE_ALT = "TokenWise report card showing the estimated annual LLM savings and cost reduction";

/** Metadata for /report/[id]. `report` is null when the id is invalid or unknown. */
export function buildReportMetadata(id: string, report: OptimisationReport | null): Metadata {
  if (!report) {
    return {
      title: `Report not found — ${SITE_NAME}`,
      description: "This report link doesn't exist or is incomplete.",
      robots: { index: false, follow: false },
    };
  }
  const summary = shareSummary(report);
  const title = `${shareTitle(summary)} — ${SITE_NAME}`;
  const description = shareDescription(summary);
  const path = reportPath(id);
  return {
    title,
    description,
    alternates: { canonical: path },
    // Reports are public by link but not meant for search results.
    robots: { index: false, follow: true },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      url: path,
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}
