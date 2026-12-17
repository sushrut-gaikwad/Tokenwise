@AGENTS.md

# TokenWise — project guide for AI coding agents

TokenWise is a free web app that tells teams what their LLM API workload costs today, which
cheaper models meet their quality needs, which pricing levers they are missing, and how much they
could save. It is also a lead-generation asset for Meterline (a fictional company that sells
committed-use LLM capacity and runs a routing gateway).

This is a 6-day internship take-home. The spec is `local-files/Web Dev Assignment 2026 Credex.pdf`.
When this file and the spec disagree, the spec wins; record the assumption in `BUILD_LOG.md`.

## Hard rules (never break these)

1. **Never invent facts.** No made-up prices, benchmark scores, tier placements, customer
   interviews, quotes, metrics, dates, hours worked or work history. If a value is unknown, leave
   a clearly marked placeholder (`TODO(source)`, `TODO(user)`) and say so.
2. **Every price traces to an official pricing page** listed in `PRICING_SOURCES.md` with the date
   it was checked. Every model tier placement traces to a public benchmark, leaderboard or provider
   doc listed in `MODEL_TIERS.md`.
3. **No secrets in the repo or the client bundle.** Secrets live only in environment variables read
   on the server. Never prefix a secret with `NEXT_PUBLIC_`. Server-only modules import
   `server-only`. Only `.env.example` (names, no values) is committed.
4. **The cost engine is deterministic and pure.** No LLM calls, no React, no Next.js, no I/O, no
   `Date.now()`/`Math.random()` inside `src/engine`. Same input → same output.
5. **The LLM is used only for plain-English intake** (and optional bonus features). Its output is
   always validated with Zod before use; on failure, timeout or invalid data, fall back to the
   manual form with a clear message. The app must fully work with AI turned off.
6. **Cost safety:** a visitor must not be able to spend more than $5/day on our LLM key
   (per-IP rate limit + max input length + hard daily spend cap, enforced server-side).
7. Do not commit, push, or deploy unless the user asks.

## Stack

Next.js 16 App Router (see `AGENTS.md`: read `node_modules/next/dist/docs/` before writing Next
code; e.g. Middleware is now called **Proxy** in v16) · React 19 · TypeScript (strict) ·
Tailwind CSS v4 · Zod v4 · Neon PostgreSQL + Drizzle ORM · Vitest · Vercel.

## Architecture

Simple layered layout. Dependencies point **downward only**:

```
src/app          routes, layouts, route handlers, OG images (UI + HTTP edge)
src/components   React components (presentational + client form state)
src/server       server-only: db (Drizzle/Neon), llm intake, email, rate limiting, env
src/engine       pure cost engine (levers, recommendations) — no framework imports
src/data         static, source-cited catalogs: model pricing, quality tiers
src/domain       Zod schemas + inferred TypeScript types; shared vocabulary
src/lib          tiny framework-free helpers (formatting, ids)
src/dev          DEV-ONLY fixtures (placeholder models). Imported only by
                 src/app/_catalog/load-model-options.ts, never in production (ESLint-enforced)
```

| Layer        | May import                                  | Must NOT import                          |
| ------------ | ------------------------------------------- | ---------------------------------------- |
| `domain`     | `zod`                                       | anything else in `src/`, React, Next     |
| `data`       | `domain`                                    | `engine`, `server`, `components`, `app`  |
| `engine`     | `domain`, `data`, `lib`                     | React, Next, `server`, any LLM/DB/fetch  |
| `server`     | `domain`, `data`, `engine`, `lib`           | `components`, `app`                      |
| `components` | `domain`, `engine`, `lib`                   | `server`                                 |
| `app`        | everything                                  | —                                        |

ESLint enforces the `domain` and `engine` boundaries (`eslint.config.mjs`).

### Cost engine contract (to implement in `src/engine`)

Per workload line, apply levers **in a fixed, documented order** so savings are never
double-counted; each lever operates on the cost left after the previous one:

1. **Model downgrade** — cheapest model whose quality tier for this task type meets the user's
   requirement. All later levers are computed on the *chosen* model's prices (caching savings on a
   model we told them to replace are not real savings).
2. **Prompt caching** — on the repeated-prefix share of input, using that provider's real cache
   read/write prices.
3. **Batch pricing** — on the share of traffic that can wait 24h, using that provider's batch prices.
4. **Routing** — share of easy requests sent to a small model; the assumed split and its rationale
   must be stated in code and docs.
5. **Committed capacity** — Meterline's flat **20% off list price** (an assumption from the spec,
   labelled as such in the UI), applied last on top of the optimised cost.

Lever contributions must sum exactly to `current − optimised`. A lever that does not apply to a
provider (e.g. no batch API) contributes 0 and says why.

## Coding standards

- `strict` TypeScript plus `noUncheckedIndexedAccess`; no `any`, no non-null `!` without a comment
  explaining why it is safe. Prefer `unknown` + Zod parsing at every trust boundary (form input,
  LLM output, DB rows, request bodies, env).
- Zod schemas are the single source of truth; derive types with `z.infer`. Don't hand-write a
  parallel interface.
- Money: USD numbers, prices stored per **1M tokens**. Never round inside the engine; round only
  for display.
- Small pure functions, named exports, no default exports outside Next.js route files.
- Files: `kebab-case.ts`; components `PascalCase.tsx`; tests `*.test.ts` next to the code.
- Server code that touches secrets/DB/LLM starts with `import "server-only";`.
- Accessibility: semantic HTML, labelled inputs, visible focus, sufficient contrast (Lighthouse
  a11y ≥ 90).
- Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`) with specific
  messages. Never `wip`/`update`.

## Commands

```
npm run dev         # local dev server
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm run build       # production build
npm test            # Vitest (to be added)
```

Run `npm run lint` and `npm run typecheck` before calling any change done.

## MVP acceptance criteria (all six required)

1. **Workload input** — ≥ 6 providers: OpenAI, Anthropic, Google, Mistral, DeepSeek, and ≥ 1
   hosted open-weight (e.g. Llama on Groq/Together); flagship, mid and smallest model per provider.
   Multiple lines, each with: provider+model, requests/month, avg input & output tokens, task type
   (chat, classification/extraction, summarisation, code generation, RAG/Q&A, agentic), quality
   requirement (must stay frontier / good enough / cheapest that works), repeated-prefix share,
   batchable share. Form state persists across reloads.
2. **Plain-English intake** — LLM → structured JSON validated by Zod; user reviews/edits before any
   cost is computed; inferred values are marked; graceful fallback to manual form; full prompts in
   `PROMPTS.md`.
3. **Cost engine** — current cost, downgrade, caching, batch, routing, committed capacity (20%);
   fixed lever order, no double counting; tiers in `MODEL_TIERS.md`, prices in
   `PRICING_SOURCES.md`.
4. **Results page** — headline current / optimised monthly / annual savings; per-line breakdown with
   one-sentence reason; top-3 model comparison per line; lever-contribution chart. Savings
   > $1,000/mo → prominent Meterline CTA. Savings < $50/mo or already efficient → say so honestly
   and offer a price-drop alert signup.
5. **Lead capture** — email (+ optional company, role, spend band) only *after* results; stored in
   Neon; transactional email with report link; per-IP rate limit, max input length, daily LLM
   spend cap on both lead form and LLM endpoint; documented cap behaviour.
6. **Shareable URL** — unique public report URL with email/company stripped; dynamic OG image
   showing savings + Twitter/X card tags.

Non-functional: Lighthouse mobile Perf ≥ 85, A11y ≥ 90, Best Practices ≥ 90 on the deployed URL;
CI (`.github/workflows/ci.yml`) runs lint, typecheck and tests on every push to `main`; ≥ 8 tests
(≥ 5 cost engine incl. one proving no double counting, ≥ 2 on LLM output validation).

## Required root files (exact names)

`README.md`, `ARCHITECTURE.md`, `BUILD_LOG.md`, `RETRO.md`, `TESTS.md`, `PRICING_SOURCES.md`,
`MODEL_TIERS.md`, `PROMPTS.md`, `GTM.md`, `UNIT_ECONOMICS.md`, `CUSTOMER_CONVERSATIONS.md`,
`LANDING_COPY.md`, `METRICS.md`, `.github/workflows/ci.yml`.

`BUILD_LOG.md`, `RETRO.md` and `CUSTOMER_CONVERSATIONS.md` record the user's real experience: an
agent may scaffold headings but must never write their factual content.

Update CLAUDE.md with the following Git workflow rules:

- Always use my configured Git username and email.
- Do not override the Git author or committer identity.
- Do not automatically commit or push changes.
- After completing a task, suggest an appropriate conventional commit message and wait for my approval.