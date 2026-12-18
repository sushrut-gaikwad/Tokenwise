/**
 * Test helpers for the intake: an in-memory GuardStore with the same semantics as the Postgres
 * statements, and builders for raw model output.
 */
import type { GuardStore } from "../guard-store";
import type { PromptModel } from "./prompt";

export class MemoryGuardStore implements GuardStore {
  readonly rate = new Map<string, number>();
  readonly usage = new Map<string, { requests: number; spentUsd: number }>();
  failWith: Error | null = null;

  async consumeRateLimit({ scope, keyHash, windowStart, limit }: Parameters<GuardStore["consumeRateLimit"]>[0]) {
    if (this.failWith) throw this.failWith;
    const key = `${scope}|${keyHash}|${windowStart.toISOString()}`;
    const count = this.rate.get(key) ?? 0;
    if (count >= limit) return false;
    this.rate.set(key, count + 1);
    return true;
  }

  async reserveBudget({ day, reserveUsd, maxRequests, capUsd }: Parameters<GuardStore["reserveBudget"]>[0]) {
    if (this.failWith) throw this.failWith;
    const row = this.usage.get(day) ?? { requests: 0, spentUsd: 0 };
    if (row.requests >= maxRequests) return "request_limit" as const;
    if (row.spentUsd + reserveUsd > capUsd) return "spend_cap" as const;
    this.usage.set(day, { requests: row.requests + 1, spentUsd: row.spentUsd + reserveUsd });
    return "ok" as const;
  }

  async settleBudget({ day, reserveUsd, actualUsd }: Parameters<GuardStore["settleBudget"]>[0]) {
    const row = this.usage.get(day);
    if (row) row.spentUsd = Math.max(0, row.spentUsd - reserveUsd + actualUsd);
  }
}

/** A few real catalogue entries, enough to exercise model matching. */
export const TEST_MODELS: PromptModel[] = [
  { providerId: "openai", modelId: "gpt-6.3-astra", displayName: "GPT-6.3 Astra" },
  { providerId: "openai", modelId: "gpt-6.2-sol", displayName: "GPT-6.2 Sol" },
  { providerId: "anthropic", modelId: "claude-sonnet-5-5", displayName: "Claude Sonnet 5.5" },
  { providerId: "groq", modelId: "openai/gpt-oss-20b", displayName: "GPT-OSS 20B (on Groq)" },
];

type Source = "explicit" | "inferred" | "unknown";
type RawField = { value: unknown; source: Source };
const f = (value: unknown, source: Source): RawField => ({ value, source });

/** A raw line where every field is unknown, to override per test. */
export function rawLine(overrides: Record<string, RawField> = {}): Record<string, RawField> {
  return {
    label: f(null, "unknown"),
    providerId: f(null, "unknown"),
    modelId: f(null, "unknown"),
    requestsPerMonth: f(null, "unknown"),
    avgInputTokens: f(null, "unknown"),
    avgOutputTokens: f(null, "unknown"),
    taskType: f(null, "unknown"),
    qualityRequirement: f(null, "unknown"),
    cacheablePrefixPercent: f(null, "unknown"),
    batchablePercent: f(null, "unknown"),
    ...overrides,
  };
}

export { f as field };

/** What a good extraction of the brief's example looks like. */
export const SUPPORT_BOT_DESCRIPTION =
  "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets.";

export function supportBotExtraction() {
  return {
    lines: [
      rawLine({
        label: f("Support bot", "explicit"),
        providerId: f("openai", "inferred"),
        modelId: f(null, "unknown"),
        requestsPerMonth: f(40000, "explicit"),
        avgInputTokens: f(3000, "inferred"),
        avgOutputTokens: f(300, "inferred"),
        taskType: f("chat", "explicit"),
        qualityRequirement: f(null, "unknown"),
        cacheablePrefixPercent: f(70, "inferred"),
        batchablePercent: f(0, "inferred"),
      }),
      rawLine({
        label: f("Nightly ticket tagging", "explicit"),
        providerId: f("openai", "inferred"),
        requestsPerMonth: f(6000000, "inferred"),
        avgInputTokens: f(500, "inferred"),
        avgOutputTokens: f(20, "inferred"),
        taskType: f("classification_extraction", "inferred"),
        batchablePercent: f(100, "inferred"),
      }),
    ],
    notes: ["GPT-4-class is not a specific model, so please choose yours."],
  };
}
