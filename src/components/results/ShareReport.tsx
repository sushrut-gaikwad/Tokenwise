"use client";

import { useState } from "react";
import type { ReportActions } from "./report-actions";

/** Share UI. The first click saves the report (POST /api/reports) and shows its public link. */
export function ShareReport({ actions }: { actions: ReportActions }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string; url?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    const result = await actions.createShareLink();
    setBusy(false);
    setMessage({ ok: result.ok, text: result.message, ...(result.url ? { url: result.url } : {}) });
  }

  return (
    <section aria-labelledby="share-heading" className="rounded-lg border border-zinc-200 bg-white p-4 sm:p-6">
      <h3 id="share-heading" className="text-base font-semibold text-zinc-900">Share this report</h3>
      <p className="mt-1 text-sm text-zinc-700">
        A public link shows your models, volumes and savings. It never shows your email, company or workload names.
      </p>
      <button
        type="button"
        onClick={share}
        disabled={busy}
        className="mt-3 rounded-md border border-teal-800 bg-white px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:cursor-wait"
      >
        {busy ? "Creating link…" : "Create share link"}
      </button>
      <div aria-live="polite" className="mt-2 text-sm">
        {message ? (
          <p className={`rounded-md border p-2 ${message.ok ? "border-teal-700 bg-teal-50" : "border-amber-400 bg-amber-50 text-amber-950"}`}>
            {message.text}
            {message.url ? <a href={message.url} className="ml-1 break-all text-teal-900 underline">{message.url}</a> : null}
          </p>
        ) : null}
      </div>
    </section>
  );
}
