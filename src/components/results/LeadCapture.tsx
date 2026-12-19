"use client";

import { forwardRef, useId, useState, type FormEvent } from "react";
import { LEAD_LIMITS, LeadSchema, SPEND_BAND_LABELS, SPEND_BANDS, type LeadIntent } from "@/domain";
import { controlClassName } from "../workload-form/FormField";
import type { ReportActions } from "./report-actions";

interface LeadCaptureProps {
  intent: LeadIntent;
  actions: ReportActions;
  /** Price-drop alerts only need an email. */
  emailOnly?: boolean;
  submitLabel: string;
}

type Status = { kind: "idle" } | { kind: "sending" } | { kind: "done"; ok: boolean; message: string; url?: string };

/**
 * Email capture shown only after results. Validated with the shared LeadSchema, then sent through
 * ReportActions (which saves the report and calls POST /api/leads). The server's message says
 * exactly what happened to the email, and the report link is always shown.
 */
export const LeadCapture = forwardRef<HTMLInputElement, LeadCaptureProps>(function LeadCapture(
  { intent, actions, emailOnly = false, submitLabel },
  emailRef,
) {
  const ids = { email: useId(), company: useId(), role: useId(), band: useId(), status: useId() };
  const [values, setValues] = useState({ email: "", company: "", role: "", spendBand: "" });
  const [errors, setErrors] = useState<Partial<Record<"email" | "company" | "role", string>>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = LeadSchema.safeParse({ ...values, intent });
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if ((field === "email" || field === "company" || field === "role") && !next[field]) next[field] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setStatus({ kind: "sending" });
    const result = await actions.submitLead(parsed.data);
    setStatus({ kind: "done", ok: result.ok, message: result.message, ...(result.url ? { url: result.url } : {}) });
  }

  const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  const describedBy = (id: string, error?: string) => (error ? `${id}-error` : undefined);

  return (
    <form onSubmit={submit} noValidate className="space-y-3" aria-describedby={ids.status}>
      <div>
        <label htmlFor={ids.email} className="block text-sm font-medium text-zinc-900">Work email</label>
        <input
          ref={emailRef}
          id={ids.email}
          type="email"
          autoComplete="email"
          maxLength={LEAD_LIMITS.email}
          value={values.email}
          onChange={set("email")}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={describedBy(ids.email, errors.email)}
          className={`mt-1 ${controlClassName}`}
        />
        {errors.email ? <p id={`${ids.email}-error`} className="mt-1 text-sm font-medium text-red-700">{errors.email}</p> : null}
      </div>

      {emailOnly ? null : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor={ids.company} className="block text-sm font-medium text-zinc-900">
              Company <span className="font-normal text-zinc-600">(optional)</span>
            </label>
            <input id={ids.company} autoComplete="organization" maxLength={LEAD_LIMITS.company} value={values.company} onChange={set("company")}
              aria-invalid={Boolean(errors.company)} aria-describedby={describedBy(ids.company, errors.company)} className={`mt-1 ${controlClassName}`} />
            {errors.company ? <p id={`${ids.company}-error`} className="mt-1 text-sm font-medium text-red-700">{errors.company}</p> : null}
          </div>
          <div>
            <label htmlFor={ids.role} className="block text-sm font-medium text-zinc-900">
              Role <span className="font-normal text-zinc-600">(optional)</span>
            </label>
            <input id={ids.role} autoComplete="organization-title" maxLength={LEAD_LIMITS.role} value={values.role} onChange={set("role")}
              aria-invalid={Boolean(errors.role)} aria-describedby={describedBy(ids.role, errors.role)} className={`mt-1 ${controlClassName}`} />
            {errors.role ? <p id={`${ids.role}-error`} className="mt-1 text-sm font-medium text-red-700">{errors.role}</p> : null}
          </div>
          <div>
            <label htmlFor={ids.band} className="block text-sm font-medium text-zinc-900">
              Monthly LLM spend <span className="font-normal text-zinc-600">(optional)</span>
            </label>
            <select id={ids.band} value={values.spendBand} onChange={set("spendBand")} className={`mt-1 ${controlClassName}`}>
              <option value="">Prefer not to say</option>
              {SPEND_BANDS.map((band) => (
                <option key={band} value={band}>{SPEND_BAND_LABELS[band]}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={status.kind === "sending"}
          className="rounded-md bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:cursor-wait"
        >
          {status.kind === "sending" ? "Sending…" : submitLabel}
        </button>
        <p className="text-xs text-zinc-600">We never show your email or company on a shared report.</p>
      </div>

      <div id={ids.status} aria-live="polite" className="text-sm">
        {status.kind === "done" ? (
          <p className={`rounded-md border p-2 ${status.ok ? "border-teal-700 bg-teal-50 text-teal-950" : "border-amber-400 bg-amber-50 text-amber-950"}`}>
            {status.message}
            {status.url ? (
              <>
                {" "}
                <a href={status.url} className="break-all font-medium text-teal-900 underline">{status.url}</a>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    </form>
  );
});
