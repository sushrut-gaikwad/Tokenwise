"use client";

import { useId, useRef, useState } from "react";
import { StepHeading } from "./StepHeading";
import type { IntakeLine } from "@/domain";
// Zod-free constants: this panel is server-rendered and part of the page's first JavaScript.
import { INTAKE_FALLBACK_MESSAGES, INTAKE_MAX_DESCRIPTION_CHARS } from "@/domain/intake-messages";

/** Client-side ceiling; the server has its own, shorter, model timeout. */
const CLIENT_TIMEOUT_MS = 30_000;

type PanelState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "filled"; count: number; notes: string[] }
  | { kind: "fallback"; message: string };

interface IntakePanelProps {
  /** Receives validated lines; returns false if the user declined to replace their entries. */
  onExtracted: (lines: IntakeLine[]) => boolean;
}

/**
 * Plain-English intake. Sends the description to our server route (never to an LLM directly),
 * validates the response, and hands the lines to the form for review. Any failure shows a
 * message pointing to the manual form, which always works.
 */
export function IntakePanel({ onExtracted }: IntakePanelProps) {
  const [description, setDescription] = useState("");
  const [state, setState] = useState<PanelState>({ kind: "idle" });
  const ids = { text: useId(), hint: useId(), count: useId(), status: useId() };
  const textRef = useRef<HTMLTextAreaElement>(null);
  const remaining = INTAKE_MAX_DESCRIPTION_CHARS - description.length;

  async function extract() {
    if (description.trim().length === 0) {
      setState({ kind: "fallback", message: "Describe your workload first, or fill in the form below." });
      textRef.current?.focus();
      return;
    }
    setState({ kind: "loading" });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description }),
        signal: controller.signal,
      });
      // The response schema (and Zod) load only when someone uses the panel.
      const [{ IntakeResponseSchema }, body] = await Promise.all([
        import("@/domain/intake"),
        response.json().catch(() => null) as Promise<unknown>,
      ]);
      const parsed = IntakeResponseSchema.safeParse(body);
      if (!parsed.success) {
        setState({ kind: "fallback", message: INTAKE_FALLBACK_MESSAGES.invalid_output });
      } else if (parsed.data.status === "fallback") {
        setState({ kind: "fallback", message: parsed.data.message });
      } else if (onExtracted(parsed.data.lines)) {
        setState({ kind: "filled", count: parsed.data.lines.length, notes: parsed.data.notes });
      } else {
        setState({ kind: "idle" });
      }
    } catch (error) {
      const timedOut = error instanceof DOMException && error.name === "AbortError";
      setState({
        kind: "fallback",
        message: INTAKE_FALLBACK_MESSAGES[timedOut ? "timeout" : "unavailable"],
      });
    } finally {
      clearTimeout(timer);
    }
  }

  const loading = state.kind === "loading";

  return (
    <section aria-labelledby={`${ids.text}-heading`}>
      <StepHeading
        step={1}
        id={`${ids.text}-heading`}
        title={
          <>
            Describe it in plain English <span className="font-normal text-zinc-500">(optional)</span>
          </>
        }
      >
        Skip this if you&apos;d rather fill in the form yourself.
      </StepHeading>

      <div className="mt-5 rounded-xl border border-teal-200 bg-gradient-to-b from-teal-50 to-white p-4 shadow-sm sm:p-6">
      <label htmlFor={ids.text} className="block text-sm font-medium text-zinc-900">
        Your workload
      </label>
      <p id={ids.hint} className="mt-1 text-sm text-zinc-600">
        AI fills in the form below for you to review. Costs and recommendations are then calculated
        by fixed rules, not by AI. Your text is sent to Groq to do this, so don&apos;t include secrets.
      </p>
      <textarea
        id={ids.text}
        ref={textRef}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={INTAKE_MAX_DESCRIPTION_CHARS}
        rows={4}
        aria-describedby={`${ids.hint} ${ids.count}`}
        placeholder="We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets."
        className="mt-2 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 shadow-xs placeholder:text-zinc-500 hover:border-zinc-400 focus:border-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/30 sm:text-sm"
      />
      <p id={ids.count} className="mt-1 text-right text-xs text-zinc-500">
        {remaining.toLocaleString("en-US")} characters left
      </p>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={extract}
          disabled={loading}
          aria-describedby={ids.status}
          className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:cursor-wait disabled:bg-teal-700"
        >
          {loading ? "Reading your description…" : "Fill the form from my description"}
        </button>
      </div>

      <div id={ids.status} aria-live="polite" className="mt-3 text-sm">
        {state.kind === "fallback" ? (
          <p className="rounded-md border border-amber-400 bg-amber-50 p-3 text-amber-950">{state.message}</p>
        ) : null}
        {state.kind === "filled" ? (
          <div className="rounded-md border border-teal-700 bg-white p-3 text-zinc-900">
            <p className="font-medium">
              Filled in {state.count} {state.count === 1 ? "workload" : "workloads"}. Review every
              field below before calculating: values marked “AI estimate” are guesses, and
              fields marked “Not in your description” need your input.
            </p>
            {state.notes.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-zinc-700">
                {state.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
      </div>
    </section>
  );
}
