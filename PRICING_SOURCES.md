# Pricing sources

Every price the cost engine uses, with the official page it comes from and the date it was checked.
The machine-readable version is [`src/data/pricing-catalog.json`](src/data/pricing-catalog.json);
each price there carries a `source` id that maps to a URL below.

**Conventions**

- All prices are USD per 1M tokens. They are the standard pay-as-you-go tier, short-context band and
  global (non-regional) processing, unless a line says otherwise.
- **Verified** means the value was copied as written from the cited page. **Derived** means it was
  computed from a rule the provider states, and it is always labelled as derived. **Not stated**
  means the page gives no value: it is left empty and never filled in by guessing.
- Discounts are combined only where the provider says they combine (see each provider's notes).
- All pages were checked on 2026-12-17.

## OpenAI

- gpt-6.3-astra (flagship): input $8.00 / output $40.00 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- gpt-6.2-sol (mid): input $2.00 / output $10.00 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- gpt-6-luna (smallest): input $0.10 / output $0.50 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- gpt-6.1-terra (additional): input $1.00 / output $5.00 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- Prompt caching, gpt-6.3-astra: write $10.00 (30m) / $20.00 (12h) / read $0.40 per 1M tokens — https://developers.openai.com/api/docs/models/gpt-6.3-astra — checked 2026-12-17
- Prompt caching, gpt-6.2-sol: write $2.50 (30m) / $5.00 (12h) / read $0.10 per 1M tokens — https://developers.openai.com/api/docs/models/gpt-6.2-sol — checked 2026-12-17
- Prompt caching, gpt-6-luna: write $0.125 (30m) / 12h not stated / read $0.01 per 1M tokens — https://developers.openai.com/api/docs/models/gpt-6-luna — checked 2026-12-17
- Prompt caching, gpt-6.1-terra: write $1.25 (30m) / $2.50 (12h) / read $0.05 per 1M tokens — https://developers.openai.com/api/docs/models/gpt-6.1-terra — checked 2026-12-17
- Batch: astra input $4.00 / cached $0.20 / output $20.00; sol $1.00 / $0.05 / $5.00; luna $0.05 / $0.005 / $0.25; terra $0.50 / $0.025 / $2.50 per 1M tokens — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- Long context (requests over 272,000 input tokens; the long rate applies to the whole request): astra $16.00 / cached $0.80 / output $60.00; sol $4.00 / $0.20 / $15.00; luna $0.20 / $0.02 / $0.75; terra $2.00 / $0.10 / $7.50 — https://developers.openai.com/api/docs/pricing — checked 2026-12-17
- Caching rules: automatic by default; minimum 1,024 tokens for GPT-5.6 and later; a 30m write is 1.25× input and a 12h write is 2.5× input — https://developers.openai.com/api/docs/guides/prompt-caching — checked 2026-12-17
- Tier positioning (Astra is the flagship, Sol balances intelligence and cost, Luna is for cost-sensitive workloads) — https://developers.openai.com/api/docs/models — checked 2026-12-17

Notes: https://platform.openai.com/docs/pricing now 301-redirects to the URL above. Astra and Sol
don't support Flex processing. The pricing page prints a cached-input price under Batch. **It does
not say whether a cache-write charge applies to batch requests.**

## Anthropic

- claude-fable-5-2 (flagship): input $8 / output $40 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- claude-sonnet-5-5 (mid): input $2 / output $10 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- claude-haiku-5-5 (smallest), prompts up to 100,000 tokens: input $0.10 / output $0.50 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- claude-haiku-5-5, prompts over 100,000 tokens: input $0.50 / output $2.50 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- claude-opus-5-5 (additional): input $4 / output $20 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Prompt caching, claude-fable-5-2: write $10 (5m) / $16 (1h) / read $0.20 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Prompt caching, claude-sonnet-5-5: write $2.50 (5m) / $4 (1h) / read $0.10 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Prompt caching, claude-haiku-5-5 (≤100K): write $0.125 (5m) / $0.20 (1h) / read $0.01 per 1M tokens; (>100K): write $0.625 / $1 / read $0.05 — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Prompt caching, claude-opus-5-5: write $5 (5m) / $8 (1h) / read $0.20 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Batch (50% off input and output): fable $4 / $20; sonnet $1 / $5; haiku (≤100K) $0.05 / $0.25, (>100K) $0.25 / $1.25; opus $2 / $10 per 1M tokens — https://platform.claude.com/docs/en/about-claude/pricing — checked 2026-12-17
- Caching rules: minimum 512 tokens for Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5; lifetime 5 minutes (refreshed free on each hit) or 1 hour — https://platform.claude.com/docs/en/build-with-claude/prompt-caching — checked 2026-12-17
- Model ids, 1M-token context, 128K max output — https://platform.claude.com/docs/en/about-claude/models/overview — checked 2026-12-17

Notes: Anthropic states that batch and caching combine ("Batch API and prompt caching discounts can
be combined"). Mythos models are excluded because they are limited to verified organisations. Fast
mode and the 1.1× US data-residency multiplier are excluded.

## Google (Gemini API)

- gemini-4-carbon (flagship): input $4.00 / output $20.00 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- gemini-4-hydrogen (mid): input $1.50 / output $7.50 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- gemini-3.1-flash-lite (smallest): input $0.25 (text/image/video) / output $1.50 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- gemini-4-neon (additional): input $3.00 / output $15.00 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- gemini-3.8-flash (additional): input $0.75 / output $3.75 per 1M tokens through 2026-12-31; $1.50 / $7.50 from 2027-01-01 — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Prompt caching (read price; Gemini 4 is implicit only and no write price is stated): carbon $0.20, hydrogen $0.075, neon $0.15 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Prompt caching, gemini-3.1-flash-lite: read $0.025 per 1M tokens, storage $1.00 per 1M tokens per hour — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Prompt caching, gemini-3.8-flash: read $0.075, storage $0.50 per 1M tokens per hour (through 2026-12-31) — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Batch: carbon input $2.00 / output $10.00 / cached $0.10; hydrogen $0.75 / $3.75 / $0.0375; flash-lite $0.125 / $0.75 / $0.0125; neon $1.50 / $7.50 / $0.075; 3.8-flash $0.375 / $1.875 / $0.0375 per 1M tokens — https://aistudio.google.com/docs/pricing — checked 2026-12-17
- Caching rules: minimum 4,096 input tokens on Gemini 4 and 3; Gemini 4 supports implicit caching only; cache writes on Gemini 4 cost 1.25× input from 2027-01-12 — https://aistudio.google.com/docs/caching — checked 2026-12-17
- Batch rules: "50% of the standard cost", 24-hour target turnaround — https://aistudio.google.com/docs/batch-api — checked 2026-12-17
- Limits and positioning (1,048,576 context, 65,536 max output) — https://aistudio.google.com/docs/models — checked 2026-12-17

Notes: ai.google.dev/gemini-api/docs/* now 301-redirects to aistudio.google.com/docs/*. Implicit
caching is best-effort, and Google says it "offers no guaranteed retention window or cost savings".

## Mistral

- mistral-large-4-0 (flagship): input $0.7 / output $2.1 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-17
- mistral-small-4-0-26-03 (mid): input $0.15 / output $0.6 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-17
- ministral-3-3b-25-12 (smallest): input $0.1 / output $0.1 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-17
- ministral-3-14b-25-12 (additional): input $0.2 / output $0.2 per 1M tokens — https://docs.mistral.ai/inference/pricing — checked 2026-12-17
- Prompt caching, mistral-large-4-0: read $0.07 per 1M tokens; write price not stated — https://docs.mistral.ai/inference/pricing — checked 2026-12-17
- Prompt caching, other models: no cached price is listed; the rule is "10% of the model's standard input token price" (so the read prices are derived: small-4 $0.015, ministral-3b $0.01, ministral-14b $0.02). Opt-in via `prompt_cache_key`; 64-token blocks — https://docs.mistral.ai/inference/conversations/advanced/prompt-caching — checked 2026-12-17
- Batch: "at a 50% discount"; per-model batch prices are **not stated** in the page text (derived 50% values are recorded separately in the catalog) — https://docs.mistral.ai/capabilities/batch/ — checked 2026-12-17
- Context windows: large-4 1M; small-4 and ministral-3 256K — https://docs.mistral.ai/getting-started/models/ — checked 2026-12-17

Notes: **Conflict:** the FAQ on https://mistral.ai/pricing gives "Mistral Large costs $0.5 /M
tokens in and $1.5 /M tokens out", while the docs table gives $0.7 / $2.1. The docs table is used,
and the conflict is unresolved. The docs pricing table has no tab label; it is read as Standard.
Mistral doesn't say whether batch and caching combine.

## DeepSeek

- deepseek-v4-pro (flagship): input (cache miss) $1.32 / output $3.96 per 1M tokens, peak rate — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-17
- deepseek-flash (smallest): input (cache miss) $0.30 / output $1.20 per 1M tokens, peak rate — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-17
- Off-peak (half the peak rate): v4-pro $0.66 / $1.98; flash $0.15 / $0.60 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-17
- Prompt caching: no write charge described / read (cache hit) v4-pro $0.044 peak ($0.022 off-peak), flash $0.006 peak ($0.003 off-peak) per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-17
- Caching rules: automatic and best-effort; minimum prefix not stated — https://api-docs.deepseek.com/guides/kv_cache — checked 2026-12-17
- Batch: **not supported** (no batch API in the docs) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-17

Notes: Peak hours are 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday. The table does not label
each price with its model. The column mapping follows the table's left-to-right order, and every
pair matches the stated "off-peak = half of peak" rule. Context (1M) and max output (384K) are one
cell shared by both models.

## Groq (hosted open-weight)

- openai/gpt-oss-120b (flagship): input $0.33 / output $0.71 per 1M tokens — https://console.groq.com/docs/model/openai/gpt-oss-120b — checked 2026-12-17
- openai/gpt-oss-20b (smallest): input $0.17 / output $0.36 per 1M tokens — https://console.groq.com/docs/model/openai/gpt-oss-20b — checked 2026-12-17
- Prompt caching, gpt-oss-120b: no write charge / read $0.17 per 1M tokens — https://console.groq.com/docs/model/openai/gpt-oss-120b — checked 2026-12-17
- Prompt caching, gpt-oss-20b: no write charge / read $0.09 per 1M tokens — https://console.groq.com/docs/model/openai/gpt-oss-20b — checked 2026-12-17
- Caching rules: 50% off cached input; minimum 128–1,024 tokens depending on model; expires after 2 hours unused — https://console.groq.com/docs/prompt-caching — checked 2026-12-17
- Batch: "50% cost discount compared to synchronous API pricing"; 24h–7d window; "does not stack with prompt caching discounts". Per-model batch prices are not printed — https://console.groq.com/docs/batch — checked 2026-12-17
- Production models, context (131,072) and max output (65,536) — https://console.groq.com/docs/models — checked 2026-12-17

Notes: https://groq.com/pricing shows no price table, so prices come from Groq's console docs.
Llama 3.1 8B and 3.3 70B are listed as "ContactSales", with no published price. Together AI was
checked as an alternative, but its serverless table lists no Llama or gpt-oss inference prices.

## Three-tier classification: ambiguous providers

| Provider  | Flagship              | Mid                     | Smallest               | Why it is ambiguous                                                                   |
| --------- | --------------------- | ----------------------- | ---------------------- | ------------------------------------------------------------------------------------- |
| OpenAI    | gpt-6.3-astra         | gpt-6.2-sol             | gpt-6-luna             | Not ambiguous: the models index names all three roles.                                 |
| Anthropic | claude-fable-5-2      | claude-sonnet-5-5       | claude-haiku-5-5       | Opus 5.5 is Anthropic's recommended default; Fable 5.2 is more capable and costs more. |
| Google    | gemini-4-carbon       | gemini-4-hydrogen       | gemini-3.1-flash-lite  | Neon vs Hydrogen are not ranked; 2.5 Flash-Lite is cheaper but access is limited.      |
| Mistral   | mistral-large-4-0     | mistral-small-4-0-26-03 | ministral-3-3b-25-12   | Every Medium model is deprecated, so there is no current mid product.                  |
| DeepSeek  | deepseek-v4-pro       | **none**                | deepseek-flash         | Only two API models. The ranking is inferred from price; the docs don't state it.     |
| Groq      | openai/gpt-oss-120b   | **none**                | openai/gpt-oss-20b     | Only two priced production models; Llama is "ContactSales" and Qwen is a preview.     |

## Assumptions (not facts from a provider)

1. The comparison uses the standard tier, short-context band and global processing. Flex,
   Priority, Fast, regional and data-residency pricing are out of scope.
2. DeepSeek's peak rate is treated as its standard price (the conservative choice).
3. Derived values (50% batch rule for Mistral and Groq, Mistral's 10% cache rule, Luna's 12h write)
   are computed from stated rules and labelled as derived.
4. Gemini 3.8 Flash's pre-2027 prices are used because they are in effect during the submission
   week.

## Open questions

- OpenAI: whether cache writes are charged inside Batch.
- Mistral: per-model batch prices; whether caching works with batch; the $0.7 vs $0.5 Large price conflict.
- Groq: the per-model minimum cacheable prefix; a citation that gpt-oss is open-weight.
- DeepSeek: the docs don't rank the two models by capability.
- Google: the Gemini 4 caching storage price; the 2027-01-12 cache-write change.

## How these were collected

Pages were fetched on 2026-12-17 with an automated fetch tool that converts pages to text. The tool
cut off some long pages and summarised the rest; values that appeared only in such a summary were
either re-fetched or left out. **Spot-check before submitting:** open each URL above and compare a
few numbers, especially the DeepSeek table and Mistral's pricing table.
