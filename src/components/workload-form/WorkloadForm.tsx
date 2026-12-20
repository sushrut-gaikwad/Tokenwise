"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type FormEvent, type Ref } from "react";
import { useFieldArray, useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { WORKLOAD_LIMITS, type IntakeFieldName, type IntakeLine, type Workload } from "@/domain";
import {
  createEmptyForm,
  createEmptyLine,
  createWorkloadFormSchema,
  type WorkloadFormValues,
} from "./form-schema";
import { hasAiFilledValues, intakeLinesToFormValues } from "./intake-to-form";
import type { ModelOption } from "./model-options";
import { loadWorkloadDraft, saveWorkloadDraft, type DraftRestoreStatus } from "./storage";
import { ErrorIcon } from "./FormField";
import { StepHeading } from "./StepHeading";
import { fieldDomId, WorkloadLineFields } from "./WorkloadLineFields";

const SAVE_DEBOUNCE_MS = 300;

const FIELD_LABELS: Record<IntakeFieldName, { label: string; domName: string }> = {
  label: { label: "Name", domName: "label" },
  providerId: { label: "Provider", domName: "provider" },
  modelId: { label: "Model", domName: "model" },
  requestsPerMonth: { label: "Requests per month", domName: "requests" },
  avgInputTokens: { label: "Avg input tokens", domName: "input-tokens" },
  avgOutputTokens: { label: "Avg output tokens", domName: "output-tokens" },
  taskType: { label: "Task type", domName: "task" },
  qualityRequirement: { label: "Quality requirement", domName: "quality" },
  cacheablePrefixPercent: { label: "Repeated prefix", domName: "prefix" },
  batchablePercent: { label: "Can wait 24 hours", domName: "batch" },
};

const RESTORE_MESSAGES: Partial<Record<DraftRestoreStatus, string>> = {
  "restored-with-changes":
    "We restored your saved workload, but some selections (such as models) are no longer available. Please choose them again.",
  discarded: "We couldn't read your saved workload, so the form has been reset.",
};

interface ErrorSummaryItem {
  href: string;
  /** 1-based workload number, or null for a form-level problem. */
  workload: number | null;
  /** Short link text, e.g. "Model". */
  field: string;
  /** Full sentence for screen readers, e.g. "Workload 1, Model: Choose a model". */
  text: string;
}

function collectErrors(
  errors: FieldErrors<WorkloadFormValues>,
  fieldKeys: readonly string[],
): ErrorSummaryItem[] {
  const items: ErrorSummaryItem[] = [];
  errors.lines?.forEach?.((lineErrors, index) => {
    const fieldKey = fieldKeys[index];
    if (!lineErrors || fieldKey === undefined) return;
    for (const [name, meta] of Object.entries(FIELD_LABELS)) {
      const message = lineErrors[name as IntakeFieldName]?.message;
      if (message) {
        items.push({
          href: `#${fieldDomId(fieldKey, meta.domName)}`,
          workload: index + 1,
          field: meta.label,
          text: `Workload ${index + 1}, ${meta.label}: ${message}`,
        });
      }
    }
  });
  const rootMessage = errors.lines?.root?.message ?? errors.lines?.message ?? errors.root?.message;
  if (rootMessage) items.push({ href: "#workload-form-actions", workload: null, field: rootMessage, text: rootMessage });
  return items;
}

export interface WorkloadFormProps {
  /** Models the user can pick. Any catalogue shaped like `ModelOption[]` works. */
  modelOptions: readonly ModelOption[];
  /** Called only with a workload that passed full validation against `WorkloadSchema`. */
  onValidSubmit: (workload: Workload) => void;
  /** Lets the plain-English panel (rendered outside this form) load extracted lines. */
  ref?: Ref<WorkloadFormHandle>;
}

export interface WorkloadFormHandle {
  /** Loads AI-extracted lines into the form. Returns false if the user keeps their entries. */
  loadExtractedLines: (lines: IntakeLine[]) => boolean;
}

/**
 * Manual workload input. Must be rendered on the client only (it reads localStorage for its
 * initial values); `WorkloadInput` mounts it after hydration.
 */
export function WorkloadForm({ modelOptions, onValidSubmit, ref }: WorkloadFormProps) {
  const [initial] = useState(() => loadWorkloadDraft(modelOptions));
  const [restoreMessage, setRestoreMessage] = useState(RESTORE_MESSAGES[initial.status]);
  const schema = useMemo(() => createWorkloadFormSchema(modelOptions), [modelOptions]);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const reviewRef = useRef<HTMLInputElement>(null);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [reviewError, setReviewError] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    subscribe,
    formState: { errors, isSubmitted, submitCount },
  } = useForm<WorkloadFormValues, unknown, Workload>({
    resolver: zodResolver(schema),
    defaultValues: initial.values,
    mode: "onTouched",
    reValidateMode: "onChange",
  });

  const { fields, append, remove } = useFieldArray({ control, name: "lines" });
  const watchedLines = useWatch({ control, name: "lines" });
  const needsReview = hasAiFilledValues({ lines: watchedLines ?? [] });

  /** Loads AI-extracted lines into the form. Returns false if the user keeps their entries. */
  const loadExtractedLines = (lines: IntakeLine[]): boolean => {
    const current = getValues();
    const isBlank =
      current.lines.length === 1 &&
      Object.entries(createEmptyLine()).every(
        ([key, value]) =>
          key === "provenance" || current.lines[0]?.[key as IntakeFieldName] === value,
      );
    if (!isBlank && !window.confirm("Replace the workloads below with the ones from your description?")) {
      return false;
    }
    reset(intakeLinesToFormValues(lines));
    setReviewConfirmed(false);
    setReviewError(false);
    setRestoreMessage(undefined);
    return true;
  };
  useImperativeHandle(ref, () => ({ loadExtractedLines }));

  // Persist every change (debounced). Storage failures are swallowed inside saveWorkloadDraft.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribe({
      formState: { values: true },
      callback: () => {
        clearTimeout(timer);
        timer = setTimeout(() => saveWorkloadDraft(getValues()), SAVE_DEBOUNCE_MS);
      },
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [subscribe, getValues]);

  const errorItems = collectErrors(errors, fields.map((field) => field.id));
  const canAdd = fields.length < WORKLOAD_LIMITS.maxLines;

  // On invalid submit RHF focuses the first invalid field; the summary is announced via role="alert".
  // AI-filled values must be confirmed as reviewed before any cost is calculated.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (needsReview && !reviewConfirmed) {
      event.preventDefault();
      setReviewError(true);
      reviewRef.current?.focus();
      return;
    }
    return handleSubmit(onValidSubmit)(event);
  };

  return (
    <section aria-labelledby="workload-form-heading">
    <StepHeading step={2} id="workload-form-heading" title="Your workloads">
      <span id="workload-form-intro">
        One workload per distinct use of an LLM, such as a support chat or a nightly tagging job. All fields
        are required unless marked optional. Your entries stay in this browser.
      </span>
    </StepHeading>
    <form onSubmit={onSubmit} noValidate aria-describedby="workload-form-intro" className="mt-5 space-y-5">

      {restoreMessage ? (
        <div
          role="status"
          className="flex items-start justify-between gap-4 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"
        >
          <p>{restoreMessage}</p>
          <button
            type="button"
            onClick={() => setRestoreMessage(undefined)}
            className="shrink-0 font-medium underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {modelOptions.length === 0 ? (
        <div role="alert" className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
          The model catalogue isn&apos;t available yet, so workloads can&apos;t be submitted.
        </div>
      ) : null}

      {submitCount > 0 && errorItems.length > 0 ? <ErrorSummary items={errorItems} /> : null}

      <div className="space-y-4">
        {fields.map((field, index) => (
          <WorkloadLineFields
            key={field.id}
            index={index}
            fieldKey={field.id}
            control={control}
            register={register}
            setValue={setValue}
            getValues={getValues}
            errors={errors.lines}
            modelOptions={modelOptions}
            canRemove={fields.length > 1}
            isSubmitted={isSubmitted}
            onRemove={() => {
              remove(index);
              // The removed group's controls are gone; move focus somewhere predictable.
              requestAnimationFrame(() => addButtonRef.current?.focus());
            }}
          />
        ))}
      </div>

      <div
        id="workload-form-actions"
        className="flex flex-col-reverse gap-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            ref={addButtonRef}
            type="button"
            disabled={!canAdd}
            aria-describedby={canAdd ? undefined : "workload-limit-note"}
            onClick={() =>
              append(createEmptyLine(), { focusName: `lines.${fields.length}.label` })
            }
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 shadow-xs hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:cursor-not-allowed disabled:text-zinc-400"
          >
            + Add another workload
          </button>
          {!canAdd ? (
            <p id="workload-limit-note" className="text-sm text-zinc-700">
              You can add up to {WORKLOAD_LIMITS.maxLines} workloads.
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Clear all workloads and start over?")) {
                reset(createEmptyForm());
                setRestoreMessage(undefined);
              }
            }}
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 underline-offset-2 hover:text-zinc-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-800"
          >
            Start over
          </button>
        </div>
        <div className="flex flex-col gap-3 sm:items-end">
        {needsReview ? (
          <div>
            <label className="flex items-start gap-2 text-sm text-zinc-900">
              <input
                ref={reviewRef}
                type="checkbox"
                checked={reviewConfirmed}
                onChange={(event) => {
                  setReviewConfirmed(event.target.checked);
                  if (event.target.checked) setReviewError(false);
                }}
                aria-invalid={reviewError}
                aria-describedby={reviewError ? "workload-review-error" : undefined}
                className="mt-0.5 size-4 accent-teal-800"
              />
              I&apos;ve checked the values filled in from my description.
            </label>
            {reviewError ? (
              <p id="workload-review-error" role="alert" className="mt-1 text-sm font-medium text-red-700">
                Please review the AI-filled values and tick the box before calculating.
              </p>
            ) : null}
          </div>
        ) : null}
        <button
          type="submit"
          className="rounded-lg bg-teal-800 px-6 py-2.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800"
        >
          Calculate savings
        </button>
        </div>
      </div>
    </form>
    </section>
  );
}

/**
 * Compact summary of what's missing, grouped by workload: "Workload 1: Model, Quality
 * requirement". Each name links to its field; screen readers hear the full sentence.
 */
function ErrorSummary({ items }: { items: readonly ErrorSummaryItem[] }) {
  const groups = new Map<number | null, ErrorSummaryItem[]>();
  for (const item of items) groups.set(item.workload, [...(groups.get(item.workload) ?? []), item]);
  const fieldCount = items.filter((item) => item.workload !== null).length;
  const title =
    fieldCount > 0
      ? `Fill in ${fieldCount} ${fieldCount === 1 ? "field" : "fields"} to calculate your savings`
      : "Fix this to calculate your savings";

  return (
    <div
      role="alert"
      aria-labelledby="workload-error-summary-title"
      className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 sm:px-5"
    >
      <div className="flex gap-3">
        <ErrorIcon className="mt-0.5 size-5 shrink-0 text-red-600" />
        <div className="min-w-0">
          <h2 id="workload-error-summary-title" className="text-sm font-semibold text-red-900">
            {title}
          </h2>
          <ul className="mt-1.5 space-y-1 text-sm text-red-900">
            {[...groups.entries()].map(([workload, groupItems]) => (
              <li key={workload ?? "form"}>
                {workload !== null ? <span className="font-medium">Workload {workload}: </span> : null}
                {groupItems.map((item, index) => (
                  <span key={item.href + item.text}>
                    <a
                      href={item.href}
                      aria-label={item.text}
                      className="underline decoration-red-300 underline-offset-2 hover:decoration-red-800 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
                    >
                      {item.field}
                    </a>
                    {index < groupItems.length - 1 ? ", " : null}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
