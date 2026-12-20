# TokenWise

TokenWise is a free tool for engineers and founders who pay for LLM APIs. Describe your workload
(or type it in plain English), and it shows what you spend today, which cheaper models meet your
quality bar, which pricing levers (caching, batch, routing, committed capacity) you are missing,
and how much you could save each month and year. It is built for engineers and founders whose API
bill keeps growing while every request still goes to the model they picked at launch, and it
doubles as a lead source for Meterline, which sells committed-use LLM capacity.

**Live app:** https://tokenwise-omega.vercel.app
**Demo video:** https://youtu.be/CL8mkWKvzYE

## Screenshots

**Landing page:** what it does, which providers it covers, and where the numbers come from.

![TokenWise landing page](docs/screenshots/1-home.png)

**Plain-English intake:** describe the workload in your own words; AI fills in the form and says
what it assumed.

![Plain-English intake filling in the form](docs/screenshots/2-plain-english-intake.png)

**Review before calculating:** every AI-filled value is marked "From your description",
"AI estimate, please check" or "Not in your description".

![AI-filled workload form with provenance badges](docs/screenshots/3-review-ai-filled-form.png)

**Results:** current and optimised monthly spend, annual savings, and how much each lever
contributes. Meterline's discount is shown separately as an assumption.

![Results headline numbers and lever chart](docs/screenshots/4-results-headline-and-levers.png)

**Recommendations:** per workload, a one-sentence reason and the top rated options with price,
quality tier and trade-off.

![Recommendation card with top rated options](docs/screenshots/5-recommendations-top-options.png)

**Sources, email and sharing:** every price links to the provider's pricing page with the date it
was checked; the report can be emailed or shared without personal details.

![Pricing sources, email capture and share panel](docs/screenshots/6-sources-email-and-share.png)

## Quick start

Requirements: Node.js 22.12+ and npm.

```bash
npm install
cp .env.example .env.local   # then fill in the values (see below)
npm run dev                  # http://localhost:3000
```

Checks:

```bash
npm run lint
npm run typecheck
npm test
```

### Environment variables

All of these are server-only. Never commit real values. See `.env.example` for defaults and
notes. Without the intake values, AI intake is off and the manual form still works. Without
`DATABASE_URL` and `RATE_LIMIT_SALT`, saving, sharing and lead capture are off but calculation
works. Without the email values, leads are stored and the visitor is told no email was sent.

| Name                         | Purpose                                                   |
| ---------------------------- | --------------------------------------------------------- |
| `DATABASE_URL`               | Postgres, e.g. Supabase (reports, leads, budget, limits)  |
| `GROQ_API_KEY`               | Groq key for plain-English intake                         |
| `GROQ_MODEL`                 | Intake model (default `openai/gpt-oss-20b`)               |
| `LLM_DAILY_SPEND_CAP_USD`    | Global daily LLM budget, below 5 (app-enforced estimate)  |
| `LLM_DAILY_REQUEST_LIMIT`    | Daily intake request ceiling (≤ your Groq plan's limit)   |
| `INTAKE_RATE_LIMIT_PER_HOUR` | Per-IP intake requests per hour (default 10)              |
| `RATE_LIMIT_SALT`            | Secret salt for hashing IPs and emails (≥ 16 characters)  |
| `REPORT_RATE_LIMIT_PER_HOUR` | Per-IP saved reports per hour (default 20)                |
| `LEAD_RATE_LIMIT_PER_HOUR`   | Per-IP lead submissions per hour (default 5)              |
| `TRUSTED_CLIENT_IP_HEADER`   | Client-IP header set by your proxy (not needed on Vercel) |
| `LLM_TIMEOUT_MS`             | Intake model timeout (default 15000)                      |
| `LLM_MAX_OUTPUT_TOKENS`      | Intake completion-token bound (default 2048)              |
| `RESEND_API_KEY`             | Resend key for the report email                           |
| `EMAIL_FROM`                 | Sender, on a domain verified in Resend                    |
| `SITE_URL`                   | Public base URL for email links, canonical and OG URLs     |
| `EMAIL_DAILY_LIMIT`          | Emails per UTC day (default 100; ≤ your Resend quota)     |
| `EMAIL_PER_RECIPIENT_DAILY_LIMIT` | Emails to one address per day (default 3)            |
| `EMAIL_TIMEOUT_MS`           | Resend request timeout (default 8000)                     |

### Database and migrations

Migrations are SQL files in `drizzle/`, generated from `src/server/db/schema.ts`:

| Migration                  | Creates                                     |
| -------------------------- | ------------------------------------------- |
| `0000_init_intake_guards`  | `llm_daily_usage`, `rate_limits`            |
| `0001_reports_and_leads`   | `reports`, `leads` (private)                |

Any Postgres works; the deployed app uses **Supabase** (free tier). The app connects with
postgres.js over TCP with prepared statements off, as Supabase's transaction pooler requires.

1. Create a Supabase project. Under **Connect**, copy two connection strings:
   - **Transaction pooler** (port 6543): `DATABASE_URL` on Vercel (serverless functions).
   - **Session pooler** (port 5432): for running migrations from your machine.
2. Apply the migrations: set `DATABASE_URL` to the session pooler string in your shell, then run
   `npm run db:migrate`. Alternatively, run the files in `drizzle/` in order in Supabase's SQL
   Editor.
3. After changing `schema.ts`, run `npm run db:generate -- --name <change>` and commit the new
   file in `drizzle/`.

Tests apply the same migrations to an in-memory PGlite database, so they need no database account. One test also runs the
real driver against PGlite served over a local socket.

### Deploy

The live app runs on Vercel, building from `main`.

1. Create the database and apply the migrations (above).
2. In Vercel, **Add New → Project** and import this repository. The Next.js preset needs no
   changes (`npm run build`). Under **Settings → Build and Deployment**, use Node.js 22.x or newer.
3. Add the environment variables (table above) for Production. The minimum for saving, sharing
   and leads is `DATABASE_URL` (Supabase transaction pooler, port 6543), `RATE_LIMIT_SALT` and
   `SITE_URL`. Add the Resend and Groq values to turn on email and AI intake.
4. Deploy. Every push to `main` deploys again; redeploy after changing environment variables.
5. Check a shared report on the live site:
   `node scripts/verify-share.mjs https://<domain> <report-id>`.

## Project structure

```
src/
  app/          Next.js routes, layouts, route handlers, OG images
  components/   React UI
  server/       server-only code: DB, LLM intake, email, rate limiting
  engine/       pure, deterministic cost engine (no React, Next, LLM or I/O)
  data/         source-cited model pricing and quality tiers
  domain/       Zod schemas and inferred TypeScript types
  lib/          small framework-free helpers
```

See `CLAUDE.md` for layer rules, `ARCHITECTURE.md` for the design and `TESTS.md` for the tests.

## Decisions

1. **The LLM only fills in the form; all money maths is deterministic code.** Intake turns a
   description into workload fields, which the visitor reviews before anything is calculated.
   Prices, savings and recommendations come from a pure TypeScript engine over a source-cited
   catalogue. Given up: an AI that could "reason" about unusual workloads. Gained: the same input
   always gives the same answer, every number traces to a pricing page, and the tool works with
   the AI switched off.
2. **Groq's `openai/gpt-oss-20b` for intake, not a frontier model.** Extracting fields from a
   short description doesn't need a frontier model, and Groq's strict JSON-schema mode plus a
   free tier keep cost and latency low. Given up: some extraction quality on messy descriptions.
   Mitigated by validating every reply with Zod, keeping a model only if the description names
   it, and marking every inferred value for review.
3. **Postgres, not Redis, for rate limits and the daily budget.** Each guard is one atomic
   `INSERT … ON CONFLICT DO UPDATE … WHERE` statement, and each call reserves its worst-case cost
   before running, so concurrent requests can't overshoot the cap. Given up: Redis's lower latency
   and sliding windows (limits use fixed hourly windows). Gained: one store for limits, budget,
   reports and leads, testable on an in-memory Postgres.
4. **Only recommend models with a sourced quality rating, and never sum strategies.** A model with
   no public benchmark for a task type is never recommended for it, and model change and routing
   are compared as alternatives rather than added. Given up: some cheaper options, and routing,
   which can't beat a full switch while routed traffic must meet the same quality bar, so it
   currently shows $0. Gained: savings an engineer managing an LLM budget can defend.
5. **Strip workload names from saved reports.** Labels like "Acme support bot" can identify a
   company, so they are removed before a report is stored or shared, and stripped again on every
   read. Given up: shared reports show "Workload 1" instead of the names typed in. Gained: a
   public link can't leak who the report is about, and leads stay in a separate private table.
