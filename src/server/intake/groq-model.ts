import "server-only";
import Groq, {
  APIConnectionError,
  APIConnectionTimeoutError,
  AuthenticationError,
  BadRequestError,
  RateLimitError,
} from "groq-sdk";
import type { IntakeConfig } from "../config";
import type { CallModel } from "./service";

/**
 * Groq call for the intake. One attempt only (`maxRetries: 0`), a hard timeout, low reasoning
 * effort, bounded completion tokens and strict JSON-schema output. No streaming: Groq does not
 * support streaming with structured outputs. No fallback to any other (paid) model.
 */
export function createGroqCaller(config: IntakeConfig): CallModel {
  const client = new Groq({
    apiKey: config.GROQ_API_KEY,
    timeout: config.LLM_TIMEOUT_MS,
    maxRetries: 0,
  });

  return async ({ system, user, jsonSchema }) => {
    try {
      const completion = await client.chat.completions.create({
        model: config.GROQ_MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "workload_extraction", schema: jsonSchema, strict: true },
        },
        reasoning_effort: "low",
        max_completion_tokens: config.LLM_MAX_OUTPUT_TOKENS,
        stream: false,
      });
      const choice = completion.choices[0];
      return {
        ok: true,
        content: choice?.message.content ?? null,
        finishReason: choice?.finish_reason ?? null,
        usage: completion.usage
          ? { promptTokens: completion.usage.prompt_tokens, completionTokens: completion.usage.completion_tokens }
          : null,
      };
    } catch (error) {
      // Most specific first: a timeout is also a connection error.
      if (error instanceof APIConnectionTimeoutError) return { ok: false, error: "timeout" };
      if (error instanceof RateLimitError) return { ok: false, error: "provider_rate_limited" };
      if (error instanceof BadRequestError) return { ok: false, error: "invalid_output" };
      if (error instanceof AuthenticationError) return { ok: false, error: "unavailable" };
      if (error instanceof APIConnectionError) return { ok: false, error: "unavailable" };
      return { ok: false, error: "unavailable" };
    }
  };
}
