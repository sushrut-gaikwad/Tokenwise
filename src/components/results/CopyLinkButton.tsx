"use client";

import { useEffect, useId, useRef, useState } from "react";

type CopyState = "idle" | "copied" | "manual";

/**
 * Copies a link and says so. If the Clipboard API is unavailable or refused (insecure context,
 * permissions), the link is selected in a read-only field so it can be copied by hand.
 */
export function CopyLinkButton({ url, label = "Copy link" }: { url: string; label?: string }) {
  const [state, setState] = useState<CopyState>("idle");
  const inputRef = useRef<HTMLInputElement>(null);
  const statusId = useId();
  const fieldId = useId();

  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 4000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("manual");
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor={fieldId} className="sr-only">Report link</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={inputRef}
          id={fieldId}
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-teal-800"
        />
        <button
          type="button"
          onClick={copy}
          aria-describedby={statusId}
          className="rounded-md bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800"
        >
          {state === "copied" ? "Copied" : label}
        </button>
      </div>
      <p id={statusId} aria-live="polite" className="min-h-5 text-sm text-zinc-700">
        {state === "copied" ? "Link copied to your clipboard." : null}
        {state === "manual" ? "Couldn't copy automatically. The link is selected: press Ctrl+C (⌘C on Mac) to copy it." : null}
      </p>
    </div>
  );
}
