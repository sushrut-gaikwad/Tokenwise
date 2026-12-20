import { describe, expect, it } from "vitest";
import { LONG_PROMPT_MIN_INPUT_TOKENS, normaliseExtraction } from "./normalise";
import { field, rawLine, SUPPORT_BOT_DESCRIPTION, supportBotExtraction, TEST_MODELS } from "./test-helpers";

const run = (raw: unknown, description = SUPPORT_BOT_DESCRIPTION) =>
  normaliseExtraction(raw, { description, models: TEST_MODELS });

describe("normaliseExtraction: valid extraction", () => {
  it("keeps both lines and their explicit / inferred / unknown sources", () => {
    const result = run(supportBotExtraction());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines).toHaveLength(2);
    const [bot, tagging] = result.lines;
    expect(bot?.requestsPerMonth).toEqual({ value: 40000, source: "explicit" });
    expect(bot?.providerId).toEqual({ value: "openai", source: "inferred" });
    expect(bot?.modelId).toEqual({ value: null, source: "unknown" });
    expect(bot?.qualityRequirement).toEqual({ value: null, source: "unknown" });
    expect(tagging?.batchablePercent).toEqual({ value: 100, source: "inferred" });
    expect(result.notes).toContain("GPT-4-class is not a specific model, so please choose yours.");
  });
});

describe("normaliseExtraction: never invents a model", () => {
  it("drops a catalogue model the description doesn't name", () => {
    const raw = supportBotExtraction();
    const [first, ...rest] = raw.lines;
    // "GPT-4-class" is not a model name, so a specific model must not survive.
    raw.lines = [{ ...first, modelId: field("gpt-6.3-astra", "inferred") }, ...rest];
    const result = run(raw);
    expect(result.ok && result.lines[0]?.modelId).toEqual({ value: null, source: "unknown" });
    expect(result.ok && result.notes.some((n) => n.includes("choose it yourself"))).toBe(true);
  });

  it("keeps a named model as explicit and fixes a mismatched provider", () => {
    const raw = { lines: [rawLine({ providerId: field("anthropic", "inferred"), modelId: field("gpt-6.2-sol", "inferred") })], notes: [] };
    const result = run(raw, "Our summariser uses gpt-6.2 sol for 1k docs a day");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines[0]?.modelId).toEqual({ value: "gpt-6.2-sol", source: "explicit" });
    expect(result.lines[0]?.providerId).toEqual({ value: "openai", source: "inferred" });
  });

  it("ignores a model id outside the catalogue", () => {
    const raw = { lines: [rawLine({ modelId: field("gpt-4o", "explicit"), label: field("Bot", "explicit") })], notes: [] };
    const result = run(raw, "We use gpt-4o");
    expect(result.ok && result.lines[0]?.modelId).toEqual({ value: null, source: "unknown" });
  });
});

describe("normaliseExtraction: missing and inconsistent fields", () => {
  it("treats a null value as unknown, whatever source the model claimed", () => {
    const raw = { lines: [rawLine({ label: field("Bot", "explicit"), requestsPerMonth: field(null, "explicit") })], notes: [] };
    const result = run(raw);
    expect(result.ok && result.lines[0]?.requestsPerMonth).toEqual({ value: null, source: "unknown" });
  });

  it("clears a value the model itself marked unknown", () => {
    const raw = { lines: [rawLine({ label: field("Bot", "explicit"), avgInputTokens: field(1200, "unknown") })], notes: [] };
    const result = run(raw);
    expect(result.ok && result.lines[0]?.avgInputTokens).toEqual({ value: null, source: "unknown" });
  });

  it("rejects out-of-range numbers and unrecognised enum values", () => {
    const raw = {
      lines: [
        rawLine({
          label: field("Bot", "explicit"),
          requestsPerMonth: field(-5, "explicit"),
          cacheablePrefixPercent: field(140, "inferred"),
          taskType: field("poetry", "explicit"),
          avgOutputTokens: field(250.6, "inferred"),
        }),
      ],
      notes: [],
    };
    const result = run(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const line = result.lines[0];
    expect(line?.requestsPerMonth.value).toBeNull();
    expect(line?.cacheablePrefixPercent.value).toBeNull();
    expect(line?.taskType.value).toBeNull();
    expect(line?.avgOutputTokens).toEqual({ value: 251, source: "inferred" });
  });

  it("drops lines with no usable values and reports nothing extracted", () => {
    const result = run({ lines: [rawLine()], notes: ["No LLM workload found."] });
    expect(result).toEqual({ ok: false, reason: "nothing_extracted", detail: "No LLM workload found." });
  });
});

describe("normaliseExtraction: invalid output", () => {
  it("rejects output that doesn't match the schema", () => {
    expect(run({ lines: "not an array", notes: [] })).toMatchObject({ ok: false, reason: "invalid_output" });
    expect(run({ lines: [{ label: "Bot" }], notes: [] })).toMatchObject({ ok: false, reason: "invalid_output" });
    expect(run(null)).toMatchObject({ ok: false, reason: "invalid_output" });
  });

  it("rejects an unknown source value", () => {
    const raw = { lines: [rawLine({ label: { value: "Bot", source: "guessed" as "inferred" } })], notes: [] };
    expect(run(raw)).toMatchObject({ ok: false, reason: "invalid_output" });
  });
});

describe("normaliseExtraction: input estimates that contradict a long prompt", () => {
  const LONG = "Support bot on GPT-6.3 Astra with a long system prompt, 40k chats a month";
  const line = (input: number, inputSource: "inferred" | "explicit", prefix: number | null) => ({
    lines: [
      rawLine({
        label: field("Support bot", "explicit"),
        requestsPerMonth: field(40000, "explicit"),
        avgInputTokens: field(input, inputSource),
        cacheablePrefixPercent: prefix === null ? field(null, "unknown") : field(prefix, "inferred"),
      }),
    ],
    notes: [],
  });

  it("clears a small AI estimate when the description mentions a long prompt, and asks the user", () => {
    // The live model returned 200 input tokens with an 80% repeated prefix for this kind of text.
    const result = run(line(200, "inferred", 80), LONG);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.lines[0]?.avgInputTokens).toEqual({ value: null, source: "unknown" });
    expect(result.notes.some((n) => n.includes("mentions a long prompt"))).toBe(true);
  });

  it("keeps an estimate at or above the threshold", () => {
    const result = run(line(LONG_PROMPT_MIN_INPUT_TOKENS, "inferred", 80), LONG);
    expect(result.ok && result.lines[0]?.avgInputTokens).toEqual({ value: LONG_PROMPT_MIN_INPUT_TOKENS, source: "inferred" });
  });

  it("never overrides a value the user stated", () => {
    const result = run(line(200, "explicit", 80), LONG);
    expect(result.ok && result.lines[0]?.avgInputTokens).toEqual({ value: 200, source: "explicit" });
  });

  it("leaves lines alone when the prompt isn't long or isn't mostly repeated", () => {
    const noMention = run(line(200, "inferred", 80), "Support bot on GPT-6.3 Astra, 40k chats a month");
    expect(noMention.ok && noMention.lines[0]?.avgInputTokens).toEqual({ value: 200, source: "inferred" });
    const lowPrefix = run(line(200, "inferred", 20), LONG);
    expect(lowPrefix.ok && lowPrefix.lines[0]?.avgInputTokens).toEqual({ value: 200, source: "inferred" });
  });

  it("recognises common phrasings of a long prompt", () => {
    for (const text of ["a huge prompt", "large system prompt", "long instructions", "lengthy context"]) {
      const result = run(line(150, "inferred", 70), `Chat bot, 10k chats a month, ${text}`);
      expect(result.ok && result.lines[0]?.avgInputTokens).toEqual({ value: null, source: "unknown" });
    }
  });
});
