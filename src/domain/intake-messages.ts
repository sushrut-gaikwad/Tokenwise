/**
 * Intake constants with no Zod dependency, so the plain-English panel can ship in the page's
 * first JavaScript without pulling in the schema library. Re-exported from `./intake`.
 */

/** Maximum description length accepted by the intake endpoint (characters). */
export const INTAKE_MAX_DESCRIPTION_CHARS = 2_000;

export const INTAKE_FALLBACK_REASONS = [
  "disabled",
  "input_too_long",
  "invalid_request",
  "rate_limited",
  "budget_exhausted",
  "provider_rate_limited",
  "timeout",
  "unavailable",
  "invalid_output",
  "nothing_extracted",
] as const;
export type IntakeFallbackReason = (typeof INTAKE_FALLBACK_REASONS)[number];

/** User-facing fallback messages. Every one points back to the manual form. */
export const INTAKE_FALLBACK_MESSAGES: Readonly<Record<IntakeFallbackReason, string>> = {
  disabled: "AI-assisted entry is turned off right now. Please fill in the form below.",
  input_too_long: `Your description is longer than ${INTAKE_MAX_DESCRIPTION_CHARS.toLocaleString("en-US")} characters. Shorten it, or fill in the form below.`,
  invalid_request: "We couldn't read that request. Please try again, or fill in the form below.",
  rate_limited: "You've used the AI helper several times in the last hour. Please fill in the form below, or try again later.",
  budget_exhausted: "The AI helper has reached today's usage limit. The form below works the same without it.",
  provider_rate_limited: "The AI provider is busy right now. Please fill in the form below, or try again in a minute.",
  timeout: "The AI helper took too long to answer. Please fill in the form below, or try again.",
  unavailable: "The AI helper is unavailable right now. Please fill in the form below.",
  invalid_output: "We couldn't read the AI's answer reliably, so nothing was filled in. Please fill in the form below.",
  nothing_extracted: "We couldn't find a workload in that description. Try naming the model, volume and task, or fill in the form below.",
};
