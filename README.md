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

All of these are server-only except `NEXT_PUBLIC_SITE_URL`. Never commit real values. See
`.env.example` for defaults and notes. Without the intake values, AI intake is off and the manual
form still works.

| Name                         | Purpose                                                   |
| ---------------------------- | --------------------------------------------------------- |
| `DATABASE_URL`               | Neon PostgreSQL (LLM budget and rate limits)              |
| `GROQ_API_KEY`               | Groq key for plain-English intake                         |
| `GROQ_MODEL`                 | Intake model (default `openai/gpt-oss-20b`)               |
| `LLM_DAILY_SPEND_CAP_USD`    | Global daily LLM budget, below 5 (app-enforced estimate)  |
| `LLM_DAILY_REQUEST_LIMIT`    | Daily intake request ceiling (≤ your Groq plan's limit)   |
| `INTAKE_RATE_LIMIT_PER_HOUR` | Per-IP intake requests per hour (default 10)              |
| `RATE_LIMIT_SALT`            | Secret salt for hashing client IPs (≥ 16 characters)      |
| `TRUSTED_CLIENT_IP_HEADER`   | Client-IP header set by your proxy (not needed on Vercel) |
| `LLM_TIMEOUT_MS`             | Intake model timeout (default 15000)                      |
| `LLM_MAX_OUTPUT_TOKENS`      | Intake completion-token bound (default 2048)              |
| `EMAIL_API_KEY`              | Transactional email provider key                          |
| `NEXT_PUBLIC_SITE_URL`       | Public base URL for emails and OG tags                    |

Database setup: create a Neon project, set `DATABASE_URL`, then run `npm run db:migrate`.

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
