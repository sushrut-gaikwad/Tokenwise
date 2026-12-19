import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { reportPath } from "@/domain";
import { ResultsView } from "@/components/results/ResultsView";
import { loadPublicReport } from "@/app/_reports/load-public-report";
import { buildReportMetadata } from "@/app/_reports/share-content";
import { readSiteUrl } from "@/server/config";

/**
 * Public, shareable report. Everything shown comes from getPublicReport: the sanitised workload
 * and the results computed when the report was saved. No lead data is read on this route, so
 * none can reach the HTML, the metadata, the image or the serialised page data.
 */

export async function generateMetadata({ params }: PageProps<"/report/[id]">): Promise<Metadata> {
  const { id } = await params;
  const loaded = await loadPublicReport(id);
  return buildReportMetadata(id, loaded.status === "ok" ? loaded.report.report : null);
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

async function SharedReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await loadPublicReport(id);
  if (loaded.status === "unavailable") {
    return (
      <p role="alert" className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
        Saved reports aren&apos;t available right now. Please try again later.
      </p>
    );
  }
  if (loaded.status === "not_found") notFound();

  const { report } = loaded;
  const siteUrl = readSiteUrl(process.env);
  const shareUrl = siteUrl ? `${siteUrl}${reportPath(report.id)}` : undefined;
  const description =
    `Saved on ${dateFormat.format(new Date(report.createdAt))} with pricing catalogue version ` +
    `${report.pricingCatalogVersion}. Prices may have changed since.`;

  return (
    <ResultsView
      payload={{ report: report.report, sources: report.sources }}
      source={{ reportId: report.id }}
      heading="LLM cost report"
      description={description}
      focusOnMount={false}
      {...(shareUrl ? { shareUrl } : {})}
    />
  );
}

export default function SharedReportPage({ params }: PageProps<"/report/[id]">) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-8 flex flex-wrap items-baseline justify-between gap-3">
        <Link href="/" className="text-sm font-semibold tracking-wide text-teal-800 uppercase hover:underline">TokenWise</Link>
        <Link href="/" className="text-sm font-medium text-teal-900 underline">Calculate your own LLM costs</Link>
      </header>
      <Suspense fallback={<p className="text-sm text-zinc-700">Loading the report…</p>}>
        <SharedReport params={params} />
      </Suspense>
    </main>
  );
}
