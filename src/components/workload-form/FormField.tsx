import type { ReactNode } from "react";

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
  className,
  children,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-zinc-900">
        {label}
        {optional ? <span className="font-normal text-zinc-600"> (optional)</span> : null}
      </label>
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

export const controlClassName =
  "block w-full rounded-md border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-900 " +
  "shadow-sm placeholder:text-zinc-500 focus:border-teal-700 focus:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-1 " +
  "aria-invalid:border-red-700 aria-invalid:ring-red-700 sm:text-sm";
