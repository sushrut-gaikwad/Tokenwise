"use client";

import { useState } from "react";
import { CopyLinkButton } from "./CopyLinkButton";
import { useReportInteraction } from "./ReportInteraction";

/**
 * Share panel. On a saved report's page the link is known and shown straight away. On the
 * calculator, the first click saves the report (POST /api/reports) and then shows the link.
 */
export function ShareReport({ url: knownUrl }: { url?: string }) {
  const { actions } = useReportInteraction();
  const [url, setUrl] = useState<string | undefined>(knownUrl);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    setError(null);
    const result = await actions.createShareLink();
    setBusy(false);
    if (result.ok && result.url) setUrl(result.url);
    else setError(result.message);
  }

  return (
    <section aria-labelledby="share-heading" className="rounded-lg border border-zinc-200 bg-white p-4 sm:p-6">
      <h3 id="share-heading" className="text-base font-semibold text-zinc-900">Share this report</h3>
      <p className="mt-1 text-sm text-zinc-700">
        Anyone with the link can see the models, volumes and savings. It never shows your email, company or
        workload names.
      </p>
      <div className="mt-3">
        {url ? (
          <CopyLinkButton url={url} />
        ) : (
          <button
            type="button"
            onClick={share}
            disabled={busy}
            className="rounded-md border border-teal-800 bg-white px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:cursor-wait"
          >
            {busy ? "Creating link…" : "Create share link"}
          </button>
        )}
      </div>
      <div aria-live="polite" className="mt-2 text-sm">
        {error ? <p className="rounded-md border border-amber-400 bg-amber-50 p-2 text-amber-950">{error}</p> : null}
      </div>
    </section>
  );
}
