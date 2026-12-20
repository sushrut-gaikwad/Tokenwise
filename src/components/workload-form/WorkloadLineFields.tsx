"use client";

import {
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormGetValues,
  type UseFormRegister,
  type UseFormSetValue,
} from "react-hook-form";
import {
  type IntakeFieldName,
  type Workload,
  QUALITY_REQUIREMENT_LABELS,
  QUALITY_REQUIREMENTS,
  TASK_TYPE_LABELS,
  TASK_TYPES,
} from "@/domain";
import { FormField, controlClassName } from "./FormField";
import type { WorkloadFormValues } from "./form-schema";
import {
  isKnownModel,
  modelsForProvider,
  PROVIDER_LABELS,
  providersWithModels,
  type ModelOption,
} from "./model-options";

const SIZE_CLASS_LABELS = { flagship: "flagship", mid: "mid-tier", small: "smallest" } as const;

interface WorkloadLineFieldsProps {
  index: number;
  /** Stable key from useFieldArray, used for DOM ids. */
  fieldKey: string;
  control: Control<WorkloadFormValues, unknown, Workload>;
  register: UseFormRegister<WorkloadFormValues>;
  setValue: UseFormSetValue<WorkloadFormValues>;
  getValues: UseFormGetValues<WorkloadFormValues>;
  errors: FieldErrors<WorkloadFormValues>["lines"];
  modelOptions: readonly ModelOption[];
  canRemove: boolean;
  onRemove: () => void;
  isSubmitted: boolean;
}

export function fieldDomId(fieldKey: string, name: string): string {
  return `workload-${fieldKey}-${name}`;
}

export function WorkloadLineFields({
  index,
  fieldKey,
  control,
  register,
  setValue,
  getValues,
  errors,
  modelOptions,
  canRemove,
  onRemove,
  isSubmitted,
}: WorkloadLineFieldsProps) {
  const providerId = useWatch({ control, name: `lines.${index}.providerId` });
  const label = useWatch({ control, name: `lines.${index}.label` });
  const lineErrors = errors?.[index];
  const providers = providersWithModels(modelOptions);
  const models = providerId ? modelsForProvider(modelOptions, providerId) : [];
  const headingId = fieldDomId(fieldKey, "heading");
  const title = `Workload ${index + 1}`;
  const id = (name: string) => fieldDomId(fieldKey, name);

  const provenance = useWatch({ control, name: `lines.${index}.provenance` }) ?? {};

  /** Removes a field's AI marker once the user changes it: the value is now theirs. */
  const clearProvenance = (...names: IntakeFieldName[]) => {
    const current = getValues(`lines.${index}.provenance`) ?? {};
    if (!names.some((name) => name in current)) return;
    const next = { ...current };
    for (const name of names) delete next[name];
    setValue(`lines.${index}.provenance`, next, { shouldDirty: true });
  };

  /** register() plus provenance clearing on change. */
  const track = (name: IntakeFieldName) => {
    const registration = register(`lines.${index}.${name}`);
    return {
      ...registration,
      onChange: async (event: { target: unknown; type?: unknown }) => {
        await registration.onChange(event);
        clearProvenance(name);
      },
    };
  };

  const providerField = register(`lines.${index}.providerId`);

  return (
    <fieldset
      aria-labelledby={headingId}
      className="rounded-xl border border-zinc-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3 sm:px-6">
        <h3 id={headingId} className="flex min-w-0 items-center gap-2 text-base font-semibold text-zinc-900">
          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold tracking-wide text-zinc-700 uppercase">
            {title}
          </span>
          {label?.trim() ? <span className="truncate font-medium text-zinc-700">{label.trim()}</span> : null}
        </h3>
        {canRemove ? (
          <button
            type="button"
            onClick={onRemove}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            Remove<span className="sr-only"> {title}</span>
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-5 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
        <GroupLabel>What it does</GroupLabel>
        <FormField
          id={id("label")}
          provenance={provenance.label}
          label="Name"
          optional
          error={lineErrors?.label?.message}
          className="sm:col-span-2"
        >
          {(aria) => (
            <input
              {...aria}
              {...track("label")}
              type="text"
              autoComplete="off"
              placeholder="e.g. Support chat"
              className={controlClassName}
            />
          )}
        </FormField>

        <FormField id={id("task")} provenance={provenance.taskType} label="Task type" error={lineErrors?.taskType?.message}>
          {(aria) => (
            <select {...aria} {...track("taskType")} className={controlClassName}>
              <option value="">Select a task type</option>
              {TASK_TYPES.map((task) => (
                <option key={task} value={task}>
                  {TASK_TYPE_LABELS[task]}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          id={id("quality")}
          provenance={provenance.qualityRequirement}
          label="Quality requirement"
          error={lineErrors?.qualityRequirement?.message}
        >
          {(aria) => (
            <select {...aria} {...track("qualityRequirement")} className={controlClassName}>
              <option value="">Select a requirement</option>
              {QUALITY_REQUIREMENTS.map((quality) => (
                <option key={quality} value={quality}>
                  {QUALITY_REQUIREMENT_LABELS[quality]}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <GroupLabel>Current model</GroupLabel>
        <FormField
          id={id("provider")}
          provenance={provenance.providerId}
          label="Provider"
          error={lineErrors?.providerId?.message}
          className="lg:col-span-2"
        >
          {(aria) => (
            <select
              {...aria}
              {...providerField}
              onChange={async (event) => {
                await providerField.onChange(event);
                const currentModel = getValues(`lines.${index}.modelId`);
                if (!isKnownModel(modelOptions, event.target.value, currentModel)) {
                  setValue(`lines.${index}.modelId`, "", {
                    shouldDirty: true,
                    shouldValidate: isSubmitted,
                  });
                  clearProvenance("providerId", "modelId");
                } else {
                  clearProvenance("providerId");
                }
              }}
              className={controlClassName}
            >
              <option value="">Select a provider</option>
              {providers.map((provider) => (
                <option key={provider} value={provider}>
                  {PROVIDER_LABELS[provider]}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          id={id("model")}
          provenance={provenance.modelId}
          label="Model"
          hint={providerId ? undefined : "Choose a provider first"}
          error={lineErrors?.modelId?.message}
          className="lg:col-span-2"
        >
          {(aria) => (
            <select {...aria} {...track("modelId")} className={controlClassName}>
              <option value="">{providerId ? "Select a model" : "Select a provider first"}</option>
              {models.map((model) => (
                <option key={model.modelId} value={model.modelId}>
                  {model.displayName}
                  {model.sizeClass ? ` (${SIZE_CLASS_LABELS[model.sizeClass]})` : ""}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <GroupLabel>Volume</GroupLabel>
        <FormField
          id={id("requests")}
          provenance={provenance.requestsPerMonth}
          label="Requests per month"
          hint="Whole number, e.g. 40,000"
          error={lineErrors?.requestsPerMonth?.message}
          className="sm:col-span-2"
        >
          {(aria) => (
            <input
              {...aria}
              {...track("requestsPerMonth")}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className={controlClassName}
            />
          )}
        </FormField>

        <FormField
          id={id("input-tokens")}
          provenance={provenance.avgInputTokens}
          label="Avg input tokens"
          hint="Per request, incl. system prompt"
          error={lineErrors?.avgInputTokens?.message}
        >
          {(aria) => (
            <input
              {...aria}
              {...track("avgInputTokens")}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className={controlClassName}
            />
          )}
        </FormField>

        <FormField
          id={id("output-tokens")}
          provenance={provenance.avgOutputTokens}
          label="Avg output tokens"
          hint="Per request"
          error={lineErrors?.avgOutputTokens?.message}
        >
          {(aria) => (
            <input
              {...aria}
              {...track("avgOutputTokens")}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className={controlClassName}
            />
          )}
        </FormField>

        <GroupLabel>Pricing levers</GroupLabel>
        <FormField
          id={id("prefix")}
          provenance={provenance.cacheablePrefixPercent}
          label="Repeated prefix"
          hint="Share of input that's identical every request (system prompt, shared context). Used for caching."
          error={lineErrors?.cacheablePrefixPercent?.message}
          suffix="%"
          className="sm:col-span-1 lg:col-span-2"
        >
          {(aria) => (
            <input
              {...aria}
              {...track("cacheablePrefixPercent")}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className={`${controlClassName} pr-9`}
            />
          )}
        </FormField>

        <FormField
          id={id("batch")}
          provenance={provenance.batchablePercent}
          label="Can wait 24 hours"
          hint="Share of requests that don't need an immediate answer. Used for batch pricing."
          error={lineErrors?.batchablePercent?.message}
          suffix="%"
          className="sm:col-span-1 lg:col-span-2"
        >
          {(aria) => (
            <input
              {...aria}
              {...track("batchablePercent")}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className={`${controlClassName} pr-9`}
            />
          )}
        </FormField>
      </div>
    </fieldset>
  );
}

/** Small heading that starts a row of related fields. Spans the whole grid. */
function GroupLabel({ children }: { children: string }) {
  return (
    <p className="-mb-2 border-t border-zinc-100 pt-4 text-xs font-semibold tracking-wide text-zinc-500 uppercase first:border-t-0 first:pt-0 sm:col-span-2 lg:col-span-4">
      {children}
    </p>
  );
}
