/**
 * Conservative upper bound on what one intake call can cost, reserved against the daily budget
 * BEFORE the provider is called.
 *
 * Assumptions (documented in ARCHITECTURE.md, "Abuse protection"):
 * 1. Input tokens ≤ UTF-8 bytes of everything we send (system prompt, user message, JSON
 *    schema), because gpt-oss uses a byte-level BPE tokenizer where every token covers at least
 *    one byte. The schema is counted because structured-output constraints may be added to the
 *    prompt.
 * 2. Plus a fixed allowance for the chat template and any provider-added instructions.
 * 3. Billed output tokens ≤ max_completion_tokens, with reasoning tokens included in that limit.
 * 4. Every input token is billed at the full (uncached) input price; cached-input discounts are
 *    ignored for the reservation.
 */

/** Allowance for template / provider-injected tokens around our text. An assumption, not a measured value. */
export const PROMPT_OVERHEAD_TOKENS = 1_000;

const encoder = new TextEncoder();

export function inputTokenUpperBound(parts: readonly string[]): number {
  return parts.reduce((total, part) => total + encoder.encode(part).length, 0) + PROMPT_OVERHEAD_TOKENS;
}

export interface TokenPricing {
  /** USD per 1M input tokens (uncached list price). */
  inputPerMTok: number;
  /** USD per 1M output tokens. */
  outputPerMTok: number;
}

export function worstCaseCostUsd(inputTokens: number, maxOutputTokens: number, pricing: TokenPricing): number {
  return (inputTokens * pricing.inputPerMTok + maxOutputTokens * pricing.outputPerMTok) / 1_000_000;
}

/** Cost of a finished call from the provider's reported usage, at full list price. */
export function actualCostUsd(
  usage: { promptTokens: number; completionTokens: number },
  pricing: TokenPricing,
): number {
  return (usage.promptTokens * pricing.inputPerMTok + usage.completionTokens * pricing.outputPerMTok) / 1_000_000;
}
