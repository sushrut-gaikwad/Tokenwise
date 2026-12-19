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
  /** Global daily LLM budget in USD; must be below $5 (the assignment's ceiling). */
  LLM_DAILY_SPEND_CAP_USD: z.coerce.number().finite().positive().lt(5),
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

/**
 * Configuration for saved reports and lead capture. DATABASE_URL and RATE_LIMIT_SALT are
 * required; without them saving reports and leads is switched off (calculation still works).
 */
const StorageEnvSchema = z.object({
  DATABASE_URL: IntakeEnvSchema.shape.DATABASE_URL,
  RATE_LIMIT_SALT: IntakeEnvSchema.shape.RATE_LIMIT_SALT,
  /** Saved reports per IP per hour. */
  REPORT_RATE_LIMIT_PER_HOUR: positiveInt.default(20),
  /** Lead submissions per IP per hour. */
  LEAD_RATE_LIMIT_PER_HOUR: positiveInt.default(5),
});

export type StorageConfig = z.infer<typeof StorageEnvSchema>;
export type StorageConfigResult = { enabled: true; config: StorageConfig } | { enabled: false; missing: string[] };

/**
 * Transactional email (Resend). All of RESEND_API_KEY, EMAIL_FROM and SITE_URL are needed to
 * send; without them leads are still stored and the visitor is told no email was sent.
 */
const EmailEnvSchema = z.object({
  RESEND_API_KEY: z.string().trim().min(1),
  /** e.g. "TokenWise <reports@your-verified-domain.com>". */
  EMAIL_FROM: z.string().trim().min(3),
  /**
   * Public base URL for links in emails. Taken from configuration, never from the request's Host
   * header, so a forged header can't put another site's link in our emails.
   */
  SITE_URL: z
    .url({ protocol: /^https?$/ })
    .transform((url) => url.replace(/\/+$/, "")),
  /** Global emails per UTC day; keep at or below your Resend plan's daily quota. */
  EMAIL_DAILY_LIMIT: positiveInt.default(100),
  /** Emails to one address per UTC day, so the form can't be used to flood someone's inbox. */
  EMAIL_PER_RECIPIENT_DAILY_LIMIT: positiveInt.default(3),
  EMAIL_TIMEOUT_MS: positiveInt.max(30_000).default(8_000),
});

export type EmailConfig = z.infer<typeof EmailEnvSchema>;
export type EmailConfigResult = { enabled: true; config: EmailConfig } | { enabled: false; missing: string[] };

function readConfig<T extends z.ZodType>(
  schema: T,
  env: Record<string, string | undefined>,
): { enabled: true; config: z.infer<T> } | { enabled: false; missing: string[] } {
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined && value !== ""));
  const parsed = schema.safeParse(cleaned);
  if (parsed.success) return { enabled: true, config: parsed.data };
  return {
    enabled: false,
    missing: [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "config")))],
  };
}

export function readStorageConfig(env: Record<string, string | undefined>): StorageConfigResult {
  return readConfig(StorageEnvSchema, env);
}

export function readEmailConfig(env: Record<string, string | undefined>): EmailConfigResult {
  return readConfig(EmailEnvSchema, env);
}

/**
 * The site's public origin, for canonical URLs, Open Graph tags and share links. From SITE_URL,
 * else Vercel's production domain (VERCEL_PROJECT_PRODUCTION_URL, set by Vercel), else null.
 * Never derived from the request's Host header.
 */
export function readSiteUrl(env: Record<string, string | undefined>): string | null {
  const configured = z.url({ protocol: /^https?$/ }).safeParse(env.SITE_URL?.trim());
  if (configured.success) return configured.data.replace(/\/+$/, "");
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel && /^[a-z0-9.-]+$/i.test(vercel)) return `https://${vercel}`;
  return null;
}
