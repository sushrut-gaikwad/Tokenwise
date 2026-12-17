# Build log


## Day 1 — 2026-12-15
**Hours worked:** 0

**Shipped today:** No implementation work.

**Learned:** N/A — no active work on the assignment today.

**Stuck on:** Received the assignment in the evening and
could not allocate a dedicated development session.

**Tomorrow:** Review the complete assignment, break down
the requirements into manageable modules, finalize the
technology stack, and initialize the project.


## Day 2 — 2026-12-16
**Hours worked:** 1.5

**Shipped today:** Read the full assignment specification
and identified the core product requirements. Set up the
Next.js 16 + TypeScript + Tailwind project and added Zod.
Wrote CLAUDE.md covering project requirements, coding
standards, architectural boundaries, and acceptance
criteria.

Created a modular src/ directory structure separating
app, components, server, engine, data, domain, and lib.
Defined Zod schemas and TypeScript types for workload
lines, task types, quality requirements, quality tiers,
and model pricing, with mandatory pricing source URLs
and verification dates.

Added ESLint rules to keep the cost engine independent
of React, Next.js, LLM integrations, and database code.
Enabled stricter TypeScript configuration, added a
typecheck script, and created .env.example.

Successfully passed lint and type-checking and committed
the initial project scaffold.

**Learned:** Understood the importance of separating
deterministic business logic from framework-specific
code. Learned how Zod provides runtime validation
alongside TypeScript's compile-time type safety.
Recognized that accurate pricing data and defensible
optimization recommendations are more important than
simply integrating an LLM into the application.

**Stuck on:** Determining a consistent approach to
provider-specific pricing structures, particularly
prompt caching, batch discounts, and their interaction
without double-counting savings. Nothing currently
blocks further development.

**Tomorrow:** Configure Vitest and implement schema
validation tests. Research official pricing for all
six required providers and document the sources in
PRICING_SOURCES.md. Establish task-specific model
quality tiers, begin implementing the deterministic
cost engine, define the optimization lever ordering,
write tests for double-counting prevention, and
configure GitHub Actions CI.

## Day 3 — 2026-12-17
**Hours worked:** 4.5

**Shipped today:** Researched official pricing for six
providers (OpenAI, Anthropic, Google, Mistral, DeepSeek,
Groq) and recorded 21 models with standard, cache, batch
and long-context prices in src/data/pricing-catalog.json
and PRICING_SOURCES.md. Every price is tagged with its
source and check date; unstated values are left null and
values derived from a stated provider rule are labelled.

Built the manual workload input form with React Hook Form
and Zod: multiple workload lines, dependent provider and
model dropdowns, numeric range validation with accessible
error messages, and localStorage persistence that safely
discards corrupt or outdated saved state. Then connected
it to the real pricing catalogue and removed the
placeholder models used during development.

Rated all 21 models for the six task types in
src/data/quality-tiers.json and MODEL_TIERS.md. Ratings
use task-specific Arena leaderboards first, then the
Artificial Analysis Intelligence Index as a labelled
proxy, then provider docs (basic tier only). 58 of the
126 ratings are left unknown where evidence was missing.

Implemented the deterministic cost engine as pure
TypeScript: baseline cost, then prompt caching, batch
pricing and Meterline's 20% committed-capacity discount,
applied in a fixed order so lever savings reconcile with
the total. Stay, full downgrade and partial routing are
compared as alternatives and never added together.
Provider-specific rules decide whether batch and caching
combine, and models that can't fit the request's context
are rejected. Loaded the quality tiers with validation,
added warnings when a recommendation relies on a proxy
rating or provider documentation, set up Vitest, and
documented the formulas in ARCHITECTURE.md. 51 tests pass.

Assumptions made (configurable and documented): routing
share of 30% (hypothetical, not measured), cache hit
rate capped at 0.9, 5-minute cache lifetime where a
provider states none, and no stacking of batch and
caching discounts unless the provider says they combine.

**Learned:** Providers disagree on whether batch and
caching discounts combine: Anthropic says they stack,
Groq says they don't, and Mistral doesn't say. Prompt
caching is not a flat discount either: writes can cost
more than normal input, so at low request volumes caching
can cost more than it saves. Applying levers in a fixed
order, each on the previous step's cost, is what makes the
per-lever savings add up exactly to the total.

**Stuck on:** Routing never wins under the current rule.
Because routed requests must meet the same quality
requirement, routing is just a blend of staying and fully
switching, and is never cheaper than the better of the
two. I need to decide whether easy requests may use a
lower tier. Six models are unknown on every task (GPT-6
Luna, Mistral Large 4, Mistral Small 4, Ministral 3 3B
and 14B, DeepSeek Flash), so some of the cheapest options
can't be recommended. The catalogue also lacks OpenAI's
batch cache-write prices, so OpenAI batch and caching are
conservatively never combined.

**Tomorrow:** Set up GitHub Actions CI for lint, type
check and tests (planned for today, not done). Build the
results page on top of the engine: headline numbers,
per-line breakdown, top-three comparison, lever chart and
the $1,000 / $50 savings messages. Start the plain-English
intake with schema validation and a manual-form fallback.

## Day 4 — YYYY-MM-DD
**Hours worked:** TODO
**Shipped today:** TODO
**Learned:** TODO
**Stuck on:** TODO
**Tomorrow:** TODO

## Day 5 — YYYY-MM-DD
**Hours worked:** TODO
**Shipped today:** TODO
**Learned:** TODO
**Stuck on:** TODO
**Tomorrow:** TODO

## Day 6 — YYYY-MM-DD
**Hours worked:** TODO
**Shipped today:** TODO
**Learned:** TODO
**Stuck on:** TODO
**Tomorrow:** TODO
