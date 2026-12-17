/**
 * DEVELOPMENT-ONLY FIXTURE. NOT REAL DATA.
 *
 * Fake models used to develop and test the workload form before the source-cited catalogue in
 * `src/data` is ready. Model ids and names are deliberately fake ("placeholder-…") and carry no
 * prices. Only `src/app/_catalog/load-model-options.ts` may import this file (enforced by ESLint),
 * and only outside production.
 */
import { z } from "zod";
import { MODEL_SIZE_CLASSES, PROVIDER_IDS } from "@/domain";
import { ModelOptionSchema, type ModelOption } from "@/components/workload-form/model-options";

if (process.env.NODE_ENV === "production") {
  throw new Error("Placeholder model options must never be loaded in production.");
}

export const PLACEHOLDER_MODEL_ID_PREFIX = "placeholder-";

const SIZE_NAMES = { flagship: "Flagship", mid: "Mid-tier", small: "Small" } as const;

export const PLACEHOLDER_MODEL_OPTIONS: readonly ModelOption[] = z.array(ModelOptionSchema).parse(
  PROVIDER_IDS.flatMap((providerId) =>
    MODEL_SIZE_CLASSES.map((sizeClass) => ({
      providerId,
      modelId: `${PLACEHOLDER_MODEL_ID_PREFIX}${providerId}-${sizeClass}`,
      displayName: `[Placeholder] ${SIZE_NAMES[sizeClass]} model`,
      sizeClass,
    })),
  ),
);
