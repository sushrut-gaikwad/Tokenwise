import { z } from "zod";

/**
 * Server configuration for the plain-English intake. Read from environment variables on the
 * server only (never NEXT_PUBLIC_). Any missing or invalid required value turns the AI intake
 * off; the manual form keeps working.
 *
 * Pure (takes the env object as an argument) so it can be tested without process.env.
 */

const positiveInt = z.coerce.number().int().positive();

const IntakeEnvSchema = z.object({
  GROQ_API_KEY: z.string().trim().min(1),
  /** Groq model id. Default: openai/gpt-oss-20b (strict JSON schema outputs supported). */
  GROQ_MODEL: z.string().trim().min(1).default("openai/gpt-oss-20b"),
  DATABASE_URL: z.string().trim().regex(/^postgres(ql)?:\/\//, "DATABASE_URL must be a postgres URL"),
  /** Hard daily spend cap in USD. The assignment requires it to stay at or below $5. */
  LLM_DAILY_SPEND_CAP_USD: z.coerce.number().finite().positive().max(5),
  /** Daily request ceiling; set it at or below your Groq plan's requests-per-day limit. */
  LLM_DAILY_REQUEST_LIMIT: positiveInt,
  /** Requests per IP per hour. */
  INTAKE_RATE_LIMIT_PER_HOUR: positiveInt.default(10),
  /** Secret salt for hashing client IPs before storage (raw IPs are never stored). */
  RATE_LIMIT_SALT: z.string().min(16, "RATE_LIMIT_SALT must be at least 16 characters"),
  LLM_TIMEOUT_MS: positiveInt.max(60_000).default(15_000),
  /** Upper bound on completion tokens (reasoning + JSON). */
  LLM_MAX_OUTPUT_TOKENS: positiveInt.max(8_192).default(2_048),
});

export type IntakeConfig = z.infer<typeof IntakeEnvSchema>;

export type IntakeConfigResult =
  | { enabled: true; config: IntakeConfig }
  | { enabled: false; missing: string[] };

export function readIntakeConfig(env: Record<string, string | undefined>): IntakeConfigResult {
  // Empty strings count as unset.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined && value !== ""));
  const parsed = IntakeEnvSchema.safeParse(cleaned);
  if (parsed.success) return { enabled: true, config: parsed.data };
  return {
    enabled: false,
    missing: [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "config")))],
  };
}
