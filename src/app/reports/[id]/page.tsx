import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SavedReportView } from "@/components/results/SavedReportView";
import { readStorageConfig } from "@/server/config";
import { createNeonStores } from "@/server/db/neon-guard-store";
import { getPublicReport } from "@/server/reports/service";

export const metadata: Metadata = {
  title: "Saved report — TokenWise",
  description: "An LLM cost report made with TokenWise.",
  // Reports are shared by link only; keep them out of search results.
  robots: { index: false, follow: false },
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

async function SavedReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const storage = readStorageConfig(process.env);
  if (!storage.enabled) {
    return <p role="alert" className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">Saved reports aren&apos;t available right now.</p>;
  }
  const saved = await getPublicReport(id, createNeonStores(storage.config.DATABASE_URL).reports);
  if (!saved) notFound();

  const description =
    `Saved on ${dateFormat.format(new Date(saved.createdAt))}, using pricing catalogue version ` +
    `${saved.pricingCatalogVersion}. Prices may have changed since.`;
  return <SavedReportView reportId={saved.id} payload={{ report: saved.report, sources: saved.sources }} description={description} />;
}

export default function SavedReportPage({ params }: PageProps<"/reports/[id]">) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-8">
        <Link href="/" className="text-sm font-semibold tracking-wide text-teal-800 uppercase hover:underline">TokenWise</Link>
        <p className="mt-2 max-w-2xl text-zinc-700">
          <Link href="/" className="font-medium text-teal-900 underline">Calculate your own LLM costs</Link>
        </p>
      </header>
      <Suspense fallback={<p className="text-sm text-zinc-700">Loading the report…</p>}>
        <SavedReport params={params} />
      </Suspense>
    </main>
  );
}
