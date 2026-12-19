# TokenWise

> **Status:** Day 1 scaffold. The app is not built yet; every section marked `TODO` will be
> filled in with real content as the work happens.

TokenWise is a free tool for engineers and founders who pay for LLM APIs. Describe your workload
(or type it in plain English), and it shows what you spend today, which cheaper models meet your
quality bar, which pricing levers (caching, batch, routing, committed capacity) you are missing,
and how much you could save each month and year.

**Live app:** TODO(user): deployed URL
**Demo video:** TODO(user): link

## Screenshots

TODO(user): add 3+ screenshots once the UI exists.

## Quick start

Requirements: Node.js 20+ and npm.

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

TODO(user): Vercel project setup steps and env var configuration.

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

See `CLAUDE.md` for layer rules and `ARCHITECTURE.md` (TODO) for the full design.

## Decisions

TODO(user): five real trade-offs, each with what was chosen, what was given up and why.

1. TODO
2. TODO
3. TODO
4. TODO
5. TODO
