# Tests

150 automated tests in 17 files, run with [Vitest](https://vitest.dev). No network, API keys or
database account is needed: databases are in-memory Postgres ([PGlite](https://pglite.dev)) with
the real migrations applied, and the LLM and email providers are replaced with fakes.

## How to run

```bash
npm ci
npm test                # all tests, once
npm run test:watch      # re-run on change
npx vitest run src/engine                       # one folder
npx vitest run src/engine/optimise.test.ts      # one file
npx vitest run -t "no double counting"          # tests whose name matches
```

CI (`.github/workflows/ci.yml`) runs `npm run lint`, `npm run typecheck` and `npm test` on every
push and pull request to `main`.

## Required by the brief

| Requirement | Where |
| --- | --- |
| ≥ 5 cost engine tests | 51 in `src/engine/` (files 1–4 below) |
| One proving levers aren't double-counted | `src/engine/optimise.test.ts` → "no double counting across levers" (2 tests: one worked example reconciled exactly, one property check over many generated inputs) |
| ≥ 2 on validating LLM output | 15 in `src/server/intake/normalise.test.ts`, 4 `invalid_output` cases in `src/server/intake/service.test.ts`, 3 schema tests in `src/server/intake/prompt.test.ts` |

## Every test file

### Cost engine (`src/engine/`, pure, no I/O)

| # | File | Tests | What it covers |
| --- | --- | --- | --- |
| 1 | `src/engine/optimise.test.ts` | 21 | Recommendations and totals. Never recommends a model below the required quality tier; uses ratings for the line's task type only; "must stay frontier" allows frontier models only and turns routing off; downgrade and routing are compared as alternatives, never added; **levers reconcile exactly with the total (no double counting)**; caching and batch are computed on the recommended model; keeps the current model when nothing is cheaper; at most three options; context-window limits; derived prices surface their derivation; commitment discount kept separate and annualised; rejects non-finite, unknown or duplicate inputs; extreme volumes keep precision. |
| 2 | `src/engine/pricing.test.ts` | 15 | Price arithmetic for one line. Per-1M-token list price; cache hit-rate estimate and cap; cache writes, cheapest lifetime, skipping caching when writes cost more than hits, provider minimum prefix lengths; batch and cache stacking only where the provider documents it; no batch savings without a batch API; no lever ever raises cost; long-context bands at and above the threshold; context and output limits. |
| 3 | `src/engine/catalog-adapter.test.ts` | 9 | Loading the real pricing catalogue. Every model loads; each provider's caching, batch and stacking rules (Anthropic, OpenAI, Google, Mistral, DeepSeek, Groq) are encoded as documented, with derived prices labelled; malformed catalogues are rejected. |
| 4 | `src/engine/tier-adapter.test.ts` | 6 | Loading the real quality-tier file. Rated placements kept and unknown ones dropped; tier, basis and source URLs copied exactly; rejects tiers rated against another catalogue version, unknown models or sources, and provider-doc ratings above "basic"; the production engine only recommends models whose sourced rating meets the requirement. |

### Plain-English intake and LLM output validation (`src/server/intake/`)

| # | File | Tests | What it covers |
| --- | --- | --- | --- |
| 5 | `src/server/intake/normalise.test.ts` | 15 | **Validating the model's JSON.** Keeps explicit / inferred / unknown sources; never invents a model the description doesn't name, and ignores ids outside the catalogue; null or "unknown" values are cleared; out-of-range numbers and unknown enum values are rejected; lines with nothing usable are dropped; output that doesn't match the schema, or has an unknown source value, is rejected; an AI input estimate that contradicts a "long prompt" in the description is cleared for the user to fill in, but a value the user stated is never touched. |
| 6 | `src/server/intake/service.test.ts` | 19 | The intake pipeline end to end with a fake model. Valid extraction and cost recording; the description is sent inside tags and tag-breaking input is neutralised; **malformed JSON, schema mismatch, truncated output and empty content all fall back to the manual form** (`invalid_output`); timeouts, provider outages and provider rate limits fall back; over-long and malformed input rejected before any call; per-IP, daily request and daily spend limits; fails closed when the database is down; disabled without config; worst-case cost pricing; IPs hashed with a salt. |
| 7 | `src/server/intake/prompt.test.ts` | 9 | The JSON schema sent to Groq meets strict-mode rules, matches the Zod schema and the form, and limits model ids to the catalogue; the system prompt treats the description as untrusted data and forbids recommendations, converts recurring-job counts to per month with a note, and never prices a long prompt in the hundreds of tokens; intake config defaults and switch-off. |
| 8 | `src/server/client-ip.test.ts` | 5 | Client IP only from a trusted header (`x-real-ip` on Vercel or a configured one); unknown IPs share one stricter bucket; non-IP values rejected; the input-token bound counts UTF-8 bytes. |

### Storage, abuse protection, reports and leads (`src/server/`)

| # | File | Tests | What it covers |
| --- | --- | --- | --- |
| 9 | `src/server/db/sql-guard-store.test.ts` | 7 | The production SQL guards on PGlite with real migrations, under concurrent requests: never reserves past the daily spend cap or request limit; never lets one client past its hourly limit; settles reservations to actual cost; end to end, the LLM is called only as many times as the budget allows, and a timed-out call keeps its worst-case reservation. |
| 10 | `src/server/db/postgres-stores.test.ts` | 2 | The production driver (postgres.js, prepared statements off as Supabase's pooler needs) against a Postgres wire-protocol server: saves and reads a report, stores a lead and records the email; rate limits stay atomic across pooled connections. |
| 11 | `src/server/reports/reports-and-leads.test.ts` | 15 | `POST /api/reports`: stores a sanitised workload (labels and ids removed) and results recomputed on the server; refuses client-supplied results; off without a database; per-client rate limit. `GET /api/reports/[id]`: only public fields, never lead data; malformed ids never queried. `POST /api/leads`: lead stored privately and emailed once; duplicates update one row and send no second email; concurrent duplicates send one email; email failure keeps the lead and says so; timeouts make no claim either way; attempt limit; email not configured; per-recipient and daily email limits; unknown reports, invalid emails and rate-limited clients store nothing. |
| 12 | `src/server/report/build-report.test.ts` | 3 | The report endpoint returns the engine's output unchanged, lists a dated source for every model shown, and rejects invalid workloads and unknown models. |
| 13 | `src/server/email/report-email.test.ts` | 4 | The report email contains the link and stored savings, escapes HTML, omits savings when there are none; email config trims `SITE_URL` and switches off when anything is missing or the URL isn't http(s). |
| 14 | `src/server/log-error.test.ts` | 2 | Server error logs keep the error name, code and message but strip connection strings and passwords. |

### Results page and sharing (`src/components/`, `src/app/`)

| # | File | Tests | What it covers |
| --- | --- | --- | --- |
| 15 | `src/app/_reports/public-report.test.tsx` | 6 | **Public data sanitisation.** Starting from a stored row that contains an email address and a company name: the public object exposes only allowed fields and no private text; the rendered dashboard HTML (including the client components' props) contains none of it; metadata and social-card text are built from totals only. Metadata has a canonical URL, Open Graph fields and an X `summary_large_image` card; missing or invalid reports are marked not found and `noindex`. |
| 16 | `src/components/results/view-model.test.ts` | 8 | Savings bands for the results page: over $1,000/month (Meterline call to action), $50–$1,000, under $50, already efficient; the hypothetical commitment discount never changes the band; savings share guards zero spend; money and percentages are rounded only for display. |
| 17 | `src/components/workload-form/intake-to-form.test.ts` | 4 | AI-extracted lines fill the form with provenance markers; unknown fields must be filled before the workload validates; markers drop once the user edits. |

## Not covered by automated tests

- Real provider calls (Groq, Resend) and the real Supabase database: these are faked or replaced
  by PGlite. `scripts/verify-share.mjs <base-url> <report-id>` checks a deployed share page,
  its metadata, images and the absence of private data.
- Browser behaviour (focus, copy-to-clipboard, layout): checked by hand in the browser.
- Lighthouse scores: measured on the deployed URL, not in CI.
