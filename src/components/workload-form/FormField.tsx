import type { ReactNode } from "react";
import type { FieldSource } from "@/domain";

/** ARIA wiring a control needs to be announced with its label, hint and error. */
export interface FieldControlProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
}

interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  /** Set when the value was filled from the plain-English description. */
  provenance?: FieldSource;
  /** Unit shown inside the control's right edge, e.g. "%". Callers add `pr-9` to the control. */
  suffix?: string;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * Label (with the AI badge on the same line), control, then either the error or the hint.
 * The error replaces the hint so a field never stacks three lines of small text; both are
 * announced through `aria-describedby`.
 */
export function FormField({
  id,
  label,
  hint,
  error,
  optional = false,
  provenance,
  suffix,
  className,
  children,
}: FormFieldProps) {
  const hintId = hint && !error ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const sourceId = provenance ? `${id}-source` : undefined;
  const describedBy = [errorId, sourceId, hintId].filter(Boolean).join(" ") || undefined;
  const badge = provenance ? PROVENANCE_BADGES[provenance] : null;

  return (
    <div className={className}>
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <label htmlFor={id} className="text-sm font-medium text-zinc-900">
          {label}
          {optional ? <span className="font-normal text-zinc-500"> (optional)</span> : null}
        </label>
        {badge ? (
          <span
            id={sourceId}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${badge.className}`}
          >
            <span aria-hidden="true">{badge.icon}</span>
            {badge.text}
          </span>
        ) : null}
      </div>
      <div className="relative mt-1.5">
        {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy })}
        {suffix ? (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-zinc-500">
            {suffix}
          </span>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-700">
          <ErrorIcon />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function ErrorIcon({ className = "mt-px size-3.5 shrink-0" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path
        fillRule="evenodd"
        d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** Visible markers for AI-filled values. Text (not colour alone) carries the meaning. */
const PROVENANCE_BADGES: Record<FieldSource, { text: string; icon: string; className: string }> = {
  explicit: { text: "From your description", icon: "✓", className: "bg-teal-50 text-teal-900 ring-teal-200" },
  inferred: { text: "AI estimate, please check", icon: "≈", className: "bg-amber-50 text-amber-950 ring-amber-300" },
  unknown: { text: "Not in your description", icon: "?", className: "bg-zinc-100 text-zinc-800 ring-zinc-300" },
};

export const controlClassName =
  "block h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 " +
  "shadow-xs transition-colors placeholder:text-zinc-400 hover:border-zinc-400 " +
  "focus:border-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-700/30 " +
  "aria-invalid:border-red-600 aria-invalid:bg-red-50/40 aria-invalid:focus-visible:ring-red-600/30 sm:text-sm";
