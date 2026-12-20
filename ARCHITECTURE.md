# Architecture

TokenWise is one Next.js 16 app on Vercel. The browser never sees a secret, a price table or the
cost formulas: it sends a workload and renders what the server returns. The cost engine is pure
TypeScript with no AI in it; the LLM only turns a plain-English description into form fields.

## System diagram

```mermaid
flowchart LR
  subgraph Browser
    Form[Workload form<br/>localStorage draft]
    Intake[Plain-English box]
    Results[Results dashboard]
    Shared["/report/[id] page"]
  end

  subgraph Vercel["Next.js on Vercel (server only)"]
    IntakeAPI["POST /api/intake"]
    CalcAPI["POST /api/calculate"]
    ReportsAPI["POST /api/reports<br/>GET /api/reports/[id]"]
    LeadsAPI["POST /api/leads"]
    Page["/report/[id]<br/>+ OG / X images"]
    Engine["Cost engine (src/engine)<br/>pure, deterministic"]
    Data[("Pricing catalogue<br/>+ quality tiers (JSON)")]
  end

  Groq["Groq<br/>openai/gpt-oss-20b"]
  DB[("Supabase Postgres<br/>reports · leads · rate_limits · llm_daily_usage")]
  Resend["Resend<br/>transactional email"]

  Intake --> IntakeAPI
  IntakeAPI -- "rate limit + budget reservation" --> DB
  IntakeAPI -- "strict JSON schema, 1 try, 15 s" --> Groq
  IntakeAPI -- "Zod-validated fields" --> Form
  Form --> CalcAPI --> Engine
  Engine --- Data
  CalcAPI --> Results
  Results -- "share / email" --> ReportsAPI
  ReportsAPI -- "recompute" --> Engine
  ReportsAPI --> DB
  Results --> LeadsAPI --> DB
  LeadsAPI --> Resend
  Shared --> Page --> DB
```

## Data flow: plain-English input → final report

1. **Describe.** The visitor types a description (max 2,000 characters) or fills the form
   directly. The form draft is kept in `localStorage`, so a reload loses nothing.
2. **Extract (AI, optional).** `POST /api/intake` checks length and shape, the per-IP hourly
   limit, then reserves one request and the worst-case cost against the daily budget in a single
   atomic SQL statement. Only then is Groq called once, with a strict JSON schema whose model ids
   are limited to the catalogue. The reply is parsed and validated with Zod, then checked again:
   a model is kept only if the description names it, and every field is marked stated, estimated
   or unknown. Any failure (timeout, invalid JSON, schema mismatch, limits, no config) returns a
   fallback with a message, and the manual form keeps working.
3. **Review.** Extracted values fill the form with badges ("From your description", "Estimated by
   AI. Please check", "Not in your description"). If any AI values are present, the visitor must
   tick a review box before calculating. Editing a field clears its badge.
4. **Calculate.** `POST /api/calculate` validates the workload with `WorkloadSchema` and runs
   `optimiseWorkload` against the source-cited pricing catalogue and quality tiers. No AI, no
   database. Levers are applied in a fixed order (model change or routing → caching → batch →
   Meterline commitment), so the per-lever savings add up exactly to the total.
5. **Show results.** The dashboard renders the engine's report as returned: headline numbers,
   lever chart, a card per line with the reason and top three options, then sources, assumptions
   and warnings. Savings over $1,000/month show the Meterline call; under $50/month or already
   efficient say so and offer a price-drop signup.
6. **Save and share.** Clicking share or asking for the email sends the workload to
   `POST /api/reports`. The server removes free-text names, recomputes the results itself and
   stores them with a random 128-bit id. `/report/[id]` renders that stored report on the server,
   with a canonical URL, Open Graph and X card tags and a generated image of the savings.
7. **Capture the lead.** `POST /api/leads` stores email, company, role and spend band in a private
   table, then sends the report link through Resend and tells the visitor exactly what happened
   to the email.

## Why this stack

- **Next.js (App Router) + React, TypeScript strict.** One codebase for UI, API routes, the
  shared page and its Open Graph images, with server-only code kept out of the client bundle
  (`server-only` imports). Server rendering makes the shared page fast and readable by link
  preview crawlers. Strict TypeScript with `noUncheckedIndexedAccess` matters most in the cost
  engine, where a silent `undefined` would become a wrong dollar figure.
- **Zod** at every trust boundary: form input, request bodies, LLM output, database rows and
  environment variables. One schema gives both the runtime check and the type.
- **A pure TypeScript cost engine** instead of anything AI-driven: same input, same output,
  unit-testable, and every number traces to a cited price.
- **Groq with `openai/gpt-oss-20b`** for intake: supports strict JSON-schema output, is fast and
  cheap ($0.17 / $0.36 per 1M tokens, in the pricing catalogue), and has a free tier. Trade-offs
  are in "Provider selection and trade-off" below.
- **Supabase Postgres + Drizzle ORM.** Rate limits, the daily budget, reports and leads all need
  one shared store with atomic updates across serverless instances; Postgres's
  `INSERT … ON CONFLICT DO UPDATE … WHERE` gives that in one statement, so no Redis is needed.
  Drizzle keeps the schema and migrations in TypeScript. Supabase was chosen after Neon didn't
  work during setup; the code uses a standard driver (postgres.js), so any Postgres works.
- **Resend** for transactional email: simple API, idempotency keys, free tier.
- **Tailwind CSS v4**, no component library: the UI is small, and accessibility (labels, focus,
  contrast) is easier to control by hand.
- **Vitest + PGlite**: fast tests, and the database tests run the real migrations and SQL on an
  in-memory Postgres with no account or secrets, so they also run in CI.

## Keeping LLM cost and latency bounded

Only the intake calls an LLM. Everything that touches money is deterministic code.

**Cost**

- **Input cap:** descriptions over 2,000 characters are refused before anything else runs, and
  request bodies over 16 KB are not parsed.
- **Output cap:** `max_completion_tokens` 2,048 (configurable, at most 8,192), with low
  reasoning effort.
- **Worst case reserved before the call:** input is bounded by the UTF-8 byte length of the
  prompt, description and schema plus 1,000 tokens (bytes ≥ tokens, so it can't be beaten with
  non-ASCII text). With the current prompt that is at most 11,029 input tokens plus 2,048 output
  tokens, about **$0.0026 per call** at Groq's list price. The reservation and the check against
  the daily cap are one atomic statement, so concurrent requests can't overshoot it; after the
  call the reservation is replaced by the actual cost.
- **Daily cap:** `LLM_DAILY_SPEND_CAP_USD` must be below $5 (enforced when the config is read).
  At $4.99 that is at least 1,910 calls a day in the worst case; real calls cost less, so more fit.
- **Daily request ceiling** (`LLM_DAILY_REQUEST_LIMIT`) and a per-IP hourly limit (default 10).
- **No retries, no fallback to a bigger model.** A timed-out call keeps its full reservation,
  because it may still be billed.
- **Fails closed:** if the database or any setting is missing, intake turns off and the manual
  form is used.
- What happens when the cap is hit: the visitor sees "The AI helper has reached today's usage limit"
  and the manual form; calculation, saving and sharing are unaffected. Details and the limits of
  these guarantees are in "What is and isn't guaranteed" below.

**Latency**

- One model call with a 15-second timeout (`LLM_TIMEOUT_MS`), no streaming, no retries.
- Low reasoning effort and a small model keep typical calls short.
- The client gives up after its own timeout and falls back to the form.
- Calculation needs no LLM and no database: one pure function call on the server.
- Saved reports are cached (`"use cache"`), since they never change, so the shared page, its
  metadata and its images don't hit the database on every view.

## Handling 10,000 reports a day

10,000 reports a day is about one every 9 seconds on average, so raw request volume is not the
problem: the engine is a pure function and Vercel scales the routes. What would need to change:

1. **The LLM budget, first.** At about $0.0026 worst case per intake call, a $5 cap allows
   roughly 1,900 calls a day. If most of 10,000 visitors used the plain-English box, the cap would
   be hit by midday. Options: raise the cap (it's a business decision: intake is the most
   valuable step), use real usage instead of the worst case once measured, shorten the prompt
   (the model list is most of it), cache identical descriptions, and move off Groq's free tier
   to a paid plan with a known rate limit.
2. **Database connections.** Keep using Supabase's transaction pooler; size the pool per
   instance; add indexes for lead queries; prune old `rate_limits` rows with a scheduled job
   (they are never deleted today).
3. **Email.** Send emails from a queue (e.g. a `pending` lead picked up by a worker) instead of
   inside the request, with retries using the existing idempotency key, and a Resend plan whose
   daily quota covers the volume. Add unsubscribe and bounce handling.
4. **Rate limiting.** Move from fixed hourly windows to sliding windows, and add a bot check on
   the lead form if abuse appears.
5. **Shared pages and images.** Already cached; at higher volume, also cache the generated images
   at the CDN with long `Cache-Control`, since reports never change.
6. **Observability.** Log counts and latencies (not content) for intake outcomes, budget use,
   email outcomes and report views, with alerts when the daily budget passes 80%.
7. **Pricing data.** A scheduled job to re-check provider pricing pages and flag changes, which
   is also what price-drop alerts would need.

---

## Plain-English intake

Code: `src/app/api/intake/route.ts` (HTTP), `src/server/intake/` (pipeline, prompt, checks,
Groq call), `src/server/db/` (Postgres guards), `src/components/workload-form/IntakePanel.tsx` (UI).
Full prompt and schema: `PROMPTS.md`.

```
Browser ── POST /api/intake {description} ──▶ route.ts (server only)
  1. length / shape check (max 2,000 chars)            → 413 / 400
  2. config present? (key, DB, caps, salt, price)      → 503 disabled
  3. per-IP hourly limit (salted IP hash, Postgres)    → 429 rate_limited
  4. reserve 1 request + worst-case cost (Postgres)    → 429 budget_exhausted
  5. Groq call: strict JSON schema, low reasoning,
     bounded tokens, timeout, no retries               → 504 / 429 / 503 / 502
  6. JSON.parse + Zod + deterministic checks           → 502 invalid_output / 422 nothing_extracted
  7. settle actual cost from usage
◀── {status:"ok", lines, notes} ── form filled, values badged, user must review
```

Every failure returns `{status: "fallback", reason, message}` and the UI shows the message above
the manual form, which always works with the AI off.

### Provider selection and trade-off

Groq `openai/gpt-oss-20b` was chosen because:

- it is usable without paid Anthropic access (the developer's constraint);
- Groq documents strict JSON-schema outputs for this model;
- it is cheap: the catalogue's verified list price is $0.17 input / $0.36 output per 1M tokens
  (`PRICING_SOURCES.md`, source `groq-model-gpt-oss-20b`).

The trade-off is quality. A 20B open-weight model reads vague descriptions less reliably than a
frontier model. That risk is contained, not removed: the schema and code checks stop invalid or
invented values, unknown fields stay empty, and every value is shown to the user for review
before any cost is calculated. A wrong estimate costs the user a correction, not a wrong report.
There is no automatic escalation to another (paid) model.

### Abuse protection and the daily budget

Shared store: **Postgres** (Supabase in production; already used for the budget), not Upstash
Redis. The driver is postgres.js (`src/server/db/postgres-stores.ts`): a small pool per server
instance, prepared statements off for Supabase's transaction pooler. Every guard is
one conditional `INSERT … ON CONFLICT DO UPDATE … WHERE … RETURNING` statement
(`src/server/db/sql-guard-store.ts`). Postgres locks the conflicting row and re-checks the
`WHERE` against its latest version, so concurrent requests on any number of Vercel instances
can't push a counter past its limit. No row returned means refused.

| Guard | Limit | Enforced by |
| --- | --- | --- |
| Description length | 2,000 characters | Zod, before any I/O |
| Request body | 16 KB | route, before parsing |
| Per-IP rate limit | `INTAKE_RATE_LIMIT_PER_HOUR` (default 10); lead form scope `lead` (default 5) | Postgres `rate_limits`, per UTC hour |
| Daily request limit | `LLM_DAILY_REQUEST_LIMIT` (required) | Postgres `llm_daily_usage` |
| Daily spend budget | `LLM_DAILY_SPEND_CAP_USD` (required, must be **below $5**) | Postgres `llm_daily_usage` |
| Output tokens | `LLM_MAX_OUTPUT_TOKENS` (default 2,048) | Groq request |
| Retries | none: `maxRetries: 0`, one call per request, no model escalation | Groq client, service |
| Timeout | `LLM_TIMEOUT_MS` (default 15 s) | Groq client |

**Reserve before calling.** Before each provider call, the service atomically reserves one
request and a worst-case cost (`src/server/intake/cost-bound.ts`). The reservation is refused if
it would take the day's total over the budget.

```
input tokens  ≤ UTF-8 bytes(system prompt + user message + JSON schema) + 1,000 overhead
output tokens ≤ max_completion_tokens
reservation   = input × uncached input price + output × output price   (catalogue list prices)
```

After a successful call, the reservation is replaced by the actual cost from the reported usage,
at full uncached price. After a **timeout or any error, the reservation stays**: the provider may
have processed, and billed, a request we never got an answer for.

**Turned off unless safe.** The intake returns `disabled` and makes no call when the API key,
database URL, budget, request limit or salt is missing or invalid, or when the configured model
has no sourced price in the catalogue. If the database is unreachable at request time, the guard
fails closed: `unavailable`, no call.

**Client IP.** Read only from a header the platform sets: `x-real-ip` on Vercel (`VERCEL=1`),
which Vercel documents as identical to `x-forwarded-for`, a header it overwrites to prevent
spoofing; elsewhere, `TRUSTED_CLIENT_IP_HEADER`. With no trusted header, all requests share one
"unknown" bucket, which is stricter, not looser. Only a salted SHA-256 of the IP is stored.

**No sensitive logging.** Server code doesn't log descriptions, IPs or provider responses.
ESLint's `no-console` is an error in `src/server` and `src/app/api`.

**Failure behaviour.** Every row falls back to the manual form with a message.

| Situation | Response | Budget effect |
| --- | --- | --- |
| Too long / malformed | 413 / 400 | none |
| Config, price or DB missing | 503 `disabled` | none |
| DB unreachable | 503 `unavailable` | none (no call made) |
| IP over hourly limit | 429 `rate_limited` | none |
| Daily requests or budget used up | 429 `budget_exhausted` | none |
| Provider 429 | 429 `provider_rate_limited` | worst case kept |
| Timeout / connection error | 504 / 503 | worst case kept |
| Invalid or truncated output | 502 `invalid_output` | actual cost if reported, else worst case |
| Success | 200 | actual cost |

Budgets reset at 00:00 UTC.

#### What is and isn't guaranteed

The app enforces the daily budget on **its own estimate** of spend: concurrent requests can't
reserve past it, and that is tested against the real SQL with concurrent requests
(`sql-guard-store.test.ts`). It is not a provider-enforced hard cap. The estimate holds only if
all of these hold:

1. **Tokens ≤ bytes.** gpt-oss uses a byte-level BPE tokenizer, so each token covers at least one byte.
2. **Overhead allowance.** The chat template and any schema instructions Groq adds fit within the 1,000-token allowance (assumed, not measured).
3. **Reasoning is included in output.** Billed output, reasoning included, stays within `max_completion_tokens`.
4. **Pricing.** Groq bills at the catalogue's list prices ($0.17 / $0.36 per 1M for gpt-oss-20b).
5. **Dedicated key.** No other app or person uses the same Groq API key.

If an assumption fails, actual spend could exceed the configured budget. Settlement records the
true usage, so later requests see it, but a single day could still overshoot.

**Provider-side backstops (manual setup, recommended):**

- **Dedicated project and key.** Create a Groq project used only by TokenWise. API keys are
  project-scoped, and each project's request limits can be set at or below the organisation's.
  Set the project's requests-per-day at or below `LLM_DAILY_REQUEST_LIMIT`. Groq enforces this
  itself.
- **Paid plans:** Groq also offers organisation-wide **monthly** spend limits that block API
  access. Its docs say spend is tracked with a 10–15 minute delay. They aren't available on the
  free tier, and there is no daily limit, so they back up the app's daily budget rather than
  replace it.

**Other limitations:**

- PGlite runs tests on one connection. Safety across many connections relies on Postgres's
  documented `ON CONFLICT DO UPDATE` locking, not on a multi-connection test.
- Rate limits use fixed hourly windows, so up to 2× the limit can pass across a window boundary.
- Old `rate_limits` rows are not pruned yet.
- The lead and saved-report endpoints use the same `rate_limits` table (see "Saved reports and
  lead capture" below).

---

## Results page

`POST /api/calculate` (`src/app/api/calculate/route.ts`) validates the workload with `WorkloadSchema`,
runs `optimiseWorkload` with the production catalogue and tiers, and returns the engine's report
unchanged, plus the pricing and rating sources behind it (`collectReportSources`). The engine and
pricing data stay on the server; the browser only receives the report.

The UI (`src/components/results/`) renders the report as-is. It formats numbers for display, but
never computes a saving. The savings thresholds use provider savings before the hypothetical
commitment discount:

- **Over $1,000 a month:** Meterline consultation call to action.
- **Under $50 a month, or nothing to change:** an honest "already efficient" message and a
  price-drop alert signup.

The Meterline 20% figure is always shown separately and labelled hypothetical.

Lead capture and sharing go through `createReportActions` (`report-actions.ts`), described next.

---

## Saved reports and lead capture

Calculating is stateless (`POST /api/calculate`, no database). A report is saved only when the
visitor shares it or asks for it by email. The first of those clicks sends the workload to
`POST /api/reports`; the returned id is reused for later clicks, so one calculation saves at most
one report.

### Tables (`src/server/db/schema.ts`, migration `drizzle/0001_reports_and_leads.sql`)

| Table     | Holds                                                                                 | Public? |
| --------- | ------------------------------------------------------------------------------------- | ------- |
| `reports` | random id, schema version, sanitised workload, engine result + sources, pricing catalogue version, created at | Yes, by id |
| `leads`   | report id, email (lower-cased), company, role, spend band, intent, email delivery status | Never |

- **Report ids** are 16 random bytes in base64url (22 characters, 128 bits), from
  `crypto.randomBytes`. Anyone with the link can read the report, so the id is the only access
  control; it can't be guessed or enumerated. Malformed ids are rejected before any query.
- **Sanitised workload.** Labels and client line ids are free text ("Acme support bot"), so they
  are dropped and lines are renamed `line-1`, `line-2`… before anything is stored. Saved reports
  therefore show "Workload 1" etc., not the names typed into the form.
- **Authoritative results.** `POST /api/reports` accepts only a workload (`WorkloadSchema` is
  strict, so a body carrying results is rejected) and recomputes the report with the engine. The
  stored result is what the server computed, with the catalogue version it used. Saved reports are
  never recalculated, so they keep the prices of the day they were saved.
- **Leads reference reports** with a foreign key (`ON DELETE RESTRICT`), and are unique per
  (report, email, intent).

### Public read and the shared report page

`GET /api/reports/[id]`, the page `/report/[id]`, its metadata and its Open Graph / X images all
go through one loader, `loadPublicReport` (`src/app/_reports/load-public-report.ts`). It wraps
`getPublicReport`, which validates the row with Zod and builds a new object with exactly these
fields: `id`, `createdAt`, `pricingCatalogVersion`, `workload`, `report`, `sources`. It never
reads the `leads` table. As defence in depth it strips labels again (from the workload and every
report line), so even a row written by hand can't leak free text. The loader uses `"use cache"`:
found reports are cached for as long as possible (they never change), misses briefly, and
malformed ids never reach the database. The old `/reports/[id]` path redirects (308).

**Rendering.** `ResultsView` has no `"use client"` directive. On `/report/[id]` it renders on the
server; only the interactive islands are client components (`ReportInteractionProvider`,
`SavingsCallout`, `LeadSection`, `ShareReport`, `CopyLinkButton`). The props that cross to the
client, and so appear in the serialised page data, are the public report, the report id and the
share URL.

**Metadata** (`buildReportMetadata` in `src/app/_reports/share-content.ts`) is built from the
report's totals only: title and description with annual savings and reduction, a canonical URL
(`/report/[id]`, made absolute by `metadataBase` from `SITE_URL`, else Vercel's
`VERCEL_PROJECT_PRODUCTION_URL`), Open Graph fields and an X `summary_large_image` card. Reports
stay `noindex`: they're public by link, not meant for search results. Next.js streams metadata to
browsers but puts it in `<head>` for HTML-only crawlers such as `facebookexternalhit`.

**Images.** `opengraph-image.tsx` and `twitter-image.tsx` render the same 1200×630 card with
`ImageResponse`: annual savings, the reduction against current spend, and current → optimised
monthly cost, all before the hypothetical Meterline discount (the same figures as the dashboard
headline). Unknown ids get a generic card, so the image doesn't reveal whether a report exists.

**Missing or invalid ids** show a "couldn't find that report" page with `noindex`. Because the
page streams, that page is served with HTTP 200; the API returns 404.

**Checking a deployment:** `node scripts/verify-share.mjs <base-url> <report-id> --private
"email,company"` fetches the page (as an HTML-only crawler), the RSC payload, the API and both
images, checks every tag above, and fails if any email address or given private string appears.

### `POST /api/leads`

Order (`src/server/leads/service.ts`):

1. Validate with `LeadSubmissionSchema` (strict: email ≤ 254, company and role ≤ 100, spend band
   from a fixed list, intent, report id). Body ≤ 4 KB.
2. Database configured? Otherwise 503, nothing stored.
3. Per-IP rate limit (`lead` scope, default 5 per hour).
4. The report must exist (404 otherwise).
5. **Store the lead first** (upsert). A repeat of the same email + report + intent updates the
   row (blank optional fields keep their earlier value) and counts the repeat; it never adds a row.
6. Email:
   - already sent for this lead → not sent again (`already_sent`);
   - email not configured → `not_configured`;
   - per-recipient (default 3 a day, keyed by a salted hash of the address) and global (default
     100 a day) limits → `limit_reached`;
   - claim the send with one atomic `UPDATE … WHERE email_status IN (…) RETURNING`, so concurrent
     duplicate submissions send one email (`in_progress` for the others);
   - send through Resend with one attempt, an 8-second timeout, and an idempotency key per lead,
     so a retry after a timeout isn't sent twice while Resend remembers the key;
   - record `sent` (with the provider message id) or `failed` (with the provider's short error
     code). At most 3 attempts per lead.

The response always includes the report path and says exactly what happened:

| Outcome          | Meaning                                                                 |
| ---------------- | ----------------------------------------------------------------------- |
| `sent`           | Resend accepted the email. Inbox delivery can't be confirmed, and the UI doesn't claim it. |
| `already_sent`   | Sent earlier for this lead; not sent again.                             |
| `in_progress`    | Another request is sending it right now.                                |
| `unconfirmed`    | Timeout or dropped connection: it may or may not have been accepted.   |
| `failed`         | The provider refused it, or the attempt limit is reached.               |
| `not_configured` | Email isn't set up; the lead is stored.                                 |
| `limit_reached`  | A daily email limit was hit; the lead is stored.                        |

The email contains only fixed text, the report link (built from `SITE_URL`, never from the
request's Host header) and the stored monthly savings figure. No visitor-typed text is included,
so the form can't be used to send arbitrary content. A lead is never deleted because an email
failed.

**Limitations:** a request that crashes mid-send leaves the lead in `sending`; it can be claimed
again after 2 minutes. There's no unsubscribe flow or price-drop alert sender yet: the
`price_drop_alert` intent is stored for later. Lead details have no retention policy or deletion
endpoint yet.

---

## Cost engine

Code: `src/engine/`. Pure TypeScript with no React, Next.js, LLM, database, network, clock or
randomness (ESLint enforces this). Same input → same output.

| File                   | Role                                                                    |
| ---------------------- | ----------------------------------------------------------------------- |
| `types.ts`             | Engine pricing model, tier table and assumptions (Zod schemas)          |
| `catalog-adapter.ts`   | `pricing-catalog.json` → engine pricing, with per-provider rules        |
| `tier-adapter.ts`      | `quality-tiers.json` → tier table; unknown ratings dropped              |
| `production-inputs.ts` | Production catalogue and quality-tier table, validated at load          |
| `pricing.ts`           | Per-model, per-segment cost math: list price → caching → batch          |
| `optimise.ts`          | Strategies, lever breakdown, options, explanations, totals              |
| `warnings.ts`          | Structured caveats shown next to the numbers                            |

Entry point:

```ts
optimiseWorkload(workload, catalog, tiers, assumptions = DEFAULT_ASSUMPTIONS): OptimisationReport
```

All inputs are validated with Zod. Non-finite numbers and out-of-range values throw. Unknown
models throw `EngineInputError`. All money is USD per month at full float64 precision; rounding
happens only in the UI.

### Notation (per workload line)

| Symbol | Meaning                                        |
| ------ | ---------------------------------------------- |
| R      | requests per month                             |
| I, O   | average input / output tokens per request      |
| p      | repeated-prefix share of input (0–1)           |
| b      | share of requests that can wait 24 h (0–1)     |
| P      | cached prefix tokens per request = p · I       |
| r      | requests sent to one model on this line        |

Prices are USD per 1M tokens. `cost(tokens, price) = tokens × price / 1,000,000`.

### Step 0: eligibility

A model can replace the current one only if all of these hold:

1. **It fits:** I + O ≤ context window, and O ≤ max output where the provider states one.
2. **It's rated:** it has a quality tier for this line's task type in the injected tier table.
   In production this comes from `src/data/quality-tiers.json` (rules in `MODEL_TIERS.md`).
   Ratings marked unknown are dropped, so those models are never eligible for that task. The file
   must be rated against the same pricing-catalogue version, or loading fails.
3. **It's good enough:** that tier meets the line's requirement (frontier ⊇ strong ⊇ basic;
   `must_stay_frontier` needs frontier, `good_enough` needs strong or better,
   `cheapest_that_works` accepts basic).

The current model is always kept as the baseline, even if the stated request exceeds its limits
(that case gets a warning).

### Step 1: price band and list cost

If a model has a long-context band and I > its threshold, the **whole request** is billed at the
long band (OpenAI > 272,000; Claude Haiku 5.5 > 100,000), as the providers state. Otherwise the
standard band is used.

```
list per request = cost(I, input) + cost(O, output)
baseline         = R × list per request   (current model, no levers)
```

### Step 2: prompt caching (on the model actually used)

Caching counts only if P > 0, the band has cache prices, and P is at least the provider's minimum
cacheable length.

**Hit-rate estimate (an assumption, not a guarantee).** We assume requests are spread evenly over
a 30-day month and share one prefix. The first request in each cache lifetime writes the cache;
the others read it:

```
W = daysPerMonth × 1440 / ttlMinutes        (cache lifetimes per month)
h = clamp(1 − W / r, 0, cacheHitRateCap)    (default cap 0.9)
```

**Cost per request** (`write` is the explicit write price, or the normal input price when the
provider charges no write fee or doesn't state one):

```
cached = P × [h × read + (1 − h) × write] + (I − P) × input + O × output   (all ÷ 1M)
```

Every lifetime the provider offers is tried (e.g. Anthropic 5 min / 1 h, OpenAI 30 min / 12 h),
and the cheapest is kept. If caching would cost at least as much as not caching (too few requests
to pay for the writes), it isn't applied. So caching savings are never negative.

### Step 3: batch, and its overlap with caching

The batchable share b of requests is billed at the cheapest option the provider allows:

| Option                    | When available                                                  |
| ------------------------- | --------------------------------------------------------------- |
| real-time (with caching)  | always (cost from step 2)                                       |
| batch only                | provider has batch prices for this band                         |
| batch + caching (stacked) | only where the provider documents that the two combine          |

```
final = r × [(1 − b) × cachedOrList + b × min(allowed options)]
```

Discounts that a provider doesn't document as combining are **never stacked**. Batch can't raise
cost, because real-time is always an option.

| Provider  | Batch × caching                                                            | Source            |
| --------- | --------------------------------------------------------------------------- | ----------------- |
| Anthropic | Stack: batch cache prices = cache prices × 0.5 (derived)                   | anthropic-pricing |
| Google    | Stack: printed batch cached-input price, no write charge in batch jobs     | google-pricing, google-caching |
| OpenAI    | Not stacked: catalogue has no batch cache-write prices for these models    | openai-pricing    |
| Mistral   | Not stacked: compatibility not stated                                      | mistral-batch     |
| Groq      | Not stacked: "The batch discount does not stack with prompt caching"       | groq-batch        |
| DeepSeek  | No batch API                                                               | deepseek-pricing  |

These rules were checked against the official pages on 2026-12-17.

### Step 4: strategies are compared, never added

Three kinds of strategy are evaluated, each through steps 1–3 with each model's own prices:

- **Stay:** keep the current model (always available, so a recommendation is never worse than
  today).
- **Downgrade:** move all traffic to one eligible model (each eligible model is tried).
- **Routing:** send a hypothetical `routingShare` (default 30%) of "easy" requests to an eligible
  model and keep the rest on the current one. Each part gets its own hit rate, from its own
  request count. Disabled for `must_stay_frontier`.

The cheapest final cost wins. Ties prefer less change (stay, then downgrade, then routing), then
provider/model id. Only the winner's model change is counted: downgrade and routing savings are
never summed. All evaluated strategies are listed on each line result for transparency.

### Step 5: committed capacity (separate)

Meterline's discount is a **hypothetical flat 20% off list price**, applied last to what's
actually billed:

```
commitment       = final × commitmentDiscount
after commitment = final − commitment
```

The results report savings and totals both **before** and **after** commitment, so pricing-lever
savings are never mixed with the hypothetical discount.

### Lever breakdown (why it reconciles)

For the chosen strategy, each lever is measured against the step before it:

```
downgrade or routing = baseline − list(chosen)     (only one is non-zero)
caching              = list(chosen) − cached(chosen)
batch                = cached(chosen) − final(chosen)
commitment           = final(chosen) × 20%
```

The four values telescope, so they sum to `baseline − after commitment` (the tests check this to
1e-9 relative tolerance). Model choice comes first because it sets the prices every later lever
uses; caching savings on a model we tell you to replace are never counted. Caching comes before
batch because it applies to all traffic, while batch applies to a subset. Commitment comes last
because it is a percentage of what's billed.

The model-change lever can be negative when a model with a higher list price wins on caching and
batch. The line then carries a `model-change-raises-list-cost` warning; the sum still reconciles.

### Output (per line)

- baseline
- chosen strategy and allocations (hit rate, cache lifetime, how batched requests are billed)
- optimised cost and savings, before and after commitment
- separate `downgrade`, `routing`, `caching`, `batch`, `commitment` savings
- top 3 eligible alternatives (cost, tier, how the tier was justified, trade-off), plus the
  current model as a fallback
- all evaluated strategies
- a one-sentence explanation
- structured warnings

Report totals: baseline, optimised, monthly and annual savings (×12) before and after commitment,
and per-lever totals.

### Assumptions (configurable, all surfaced as warnings)

| Assumption               | Default | Why                                                                     |
| ------------------------ | ------- | ----------------------------------------------------------------------- |
| `routingShare`           | 0.30    | Hypothetical share of easy requests. **Not measured traffic.**          |
| `cacheHitRateCap`        | 0.90    | Allows for bursty traffic, multiple prefixes and best-effort caches     |
| `assumedCacheTtlMinutes` | 5       | Used where a provider states no lifetime (Google, Mistral, DeepSeek)    |
| `daysPerMonth`           | 30      | Month length for counting cache lifetimes                               |
| `commitmentDiscount`     | 0.20    | Meterline's hypothetical flat discount, from the assignment brief       |

Other modelling choices:

- **Baseline:** assumes no caching or batch today. Users who already use them will see overstated
  savings (warned).
- **DeepSeek:** priced at peak rates; off-peak discounts are not modelled.
- **Derived prices:** used only where a provider states the rule, each with its source and
  formula (Mistral and Groq batch at 50%, Mistral Small/Ministral cache reads at 10%, Anthropic
  batch × cache at 0.5×). Each one used in a recommendation appears as a `derived-price` warning.
- **Groq minimum cacheable size:** per-model values aren't published, so the top of the stated
  128–1024 range is used (conservative).
- **Unstated write prices** (Google real-time, Mistral, DeepSeek): misses are billed at the normal
  input price.
- **Not modelled:** Google's announced cache-write charge from 2027-01-12.

### Limitations

- **Hit rates are estimates.** Real traffic is bursty and may use several prefixes, so actual
  hits can be lower. Best-effort providers promise no hits at all. Caching savings are shown as
  estimates, never guaranteed.
- **Averages hide distributions.** The long-context band is chosen from the *average* input, so a
  workload that mixes short and very long requests is mispriced.
- **One pooled hit rate per model per line.** Batch and real-time requests on the same model are
  assumed to share one cache.
- **Routing under the current rule.** Routed requests must go to a model that meets the line's
  quality requirement. Routing is then a fixed blend of stay and downgrade, so its cost always
  lies between the two and it is never cheaper than the better of them. It is still evaluated and
  shown.
- **Rating evidence varies.** A tier can rest on a task-specific benchmark, on a general
  capability index used as a proxy, or (basic tier only) on the provider's own documentation.
  When a recommendation rests on a proxy or provider docs, the line carries a `tier-from-proxy`
  or `tier-from-provider-doc` warning, and the option's trade-off says so.
- **Unknown ratings exclude models.** Many models are unknown for many tasks (see
  `MODEL_TIERS.md`), so the engine can't recommend them even when they are cheap.
