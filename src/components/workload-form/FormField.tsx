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
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/** Label + control + hint + error, with the error announced via `aria-describedby`. */
export function FormField({
  id,
  label,
  hint,
  error,
  optional = false,
  provenance,
  className,
  children,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const sourceId = provenance ? `${id}-source` : undefined;
  const describedBy = [errorId, sourceId, hintId].filter(Boolean).join(" ") || undefined;
  const badge = provenance ? PROVENANCE_BADGES[provenance] : null;

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-zinc-900">
        {label}
        {optional ? <span className="font-normal text-zinc-600"> (optional)</span> : null}
      </label>
      {badge ? (
        <p id={sourceId} className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${badge.className}`}>
          <span aria-hidden="true">{badge.icon}</span>
          {badge.text}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="mt-0.5 text-xs text-zinc-600">
          {hint}
        </p>
      ) : null}
      <div className="mt-1">
        {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy })}
      </div>
      {error ? (
        <p id={errorId} className="mt-1 flex gap-1 text-sm font-medium text-red-700">
          <span aria-hidden="true">⚠</span>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Visible markers for AI-filled values. Text (not colour alone) carries the meaning. */
const PROVENANCE_BADGES: Record<FieldSource, { text: string; icon: string; className: string }> = {
  explicit: { text: "From your description", icon: "✓", className: "bg-teal-50 text-teal-900" },
  inferred: { text: "Estimated by AI. Please check", icon: "≈", className: "bg-amber-100 text-amber-950" },
  unknown: { text: "Not in your description. Please fill in", icon: "?", className: "bg-zinc-100 text-zinc-800" },
};

export const controlClassName =
  "block w-full rounded-md border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-900 " +
  "shadow-sm placeholder:text-zinc-500 focus:border-teal-700 focus:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-1 " +
  "aria-invalid:border-red-700 aria-invalid:ring-red-700 sm:text-sm";
