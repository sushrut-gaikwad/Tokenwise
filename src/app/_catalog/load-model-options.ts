import type { ModelOption } from "@/components/workload-form";

export type ModelOptionsSource = "catalog" | "placeholder" | "unavailable";

export interface LoadedModelOptions {
  options: readonly ModelOption[];
  source: ModelOptionsSource;
}

/**
 * The single place that decides where the workload form's models come from.
 *
 * TODO(catalog): once the source-cited catalogue in `src/data` is merged, return it here for every
 * environment (`{ options: catalog, source: "catalog" }`). A `ModelCatalog` is already assignable
 * to `readonly ModelOption[]`, so the form needs no changes.
 */
export async function loadModelOptions(): Promise<LoadedModelOptions> {
  if (process.env.NODE_ENV !== "production") {
    // Dynamic import inside a dev-only branch: production builds never evaluate the fixture.
    const { PLACEHOLDER_MODEL_OPTIONS } = await import("@/dev/placeholder-model-options");
    return { options: PLACEHOLDER_MODEL_OPTIONS, source: "placeholder" };
  }
  return { options: [], source: "unavailable" };
}
