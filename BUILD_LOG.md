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

## Day 4 — 2026-12-18
**Hours worked:** 3

**Shipped today:** Built the plain-English intake. A
server-only route sends the visitor's description to
Groq (openai/gpt-oss-20b, free tier) with a strict JSON
schema and low reasoning effort, then validates the reply
with Zod. Each field is marked as stated, estimated or
unknown, and a model is kept only if the description
actually names it. The filled form shows these badges and
must be reviewed before any cost is computed. On a timeout,
rate limit, invalid reply or missing config, the visitor
gets a clear message and the manual form. Automatic
retries are off. The full prompt and schema are in
PROMPTS.md.

Added abuse protection backed by Neon Postgres: per-IP
rate limits (IPs stored only as salted hashes), a 2,000
character input limit, a daily request limit and a daily
spend budget set below $5. Each request reserves its
worst-case cost up front with a single atomic SQL update,
and timeouts and errors keep the reservation. The client IP
is only read from a trusted header; otherwise everyone
shares one bucket. Intake turns itself off if the database
or config is missing. Tests run the guards against an
in-memory Postgres (PGlite), including concurrent requests
racing for the last of the budget. ARCHITECTURE.md lists
what is and isn't guaranteed.

Built the results page. The engine runs on the server and
the page only displays its report: current and optimised
monthly cost, annual savings, Meterline's 20% shown
separately, a lever chart with a table view, and a card per
workload line with the reason and top three options.
Savings above $1,000 a month show the consultation prompt;
below $50 or already efficient, the page says so and offers
a price-drop alert. Pricing and rating sources, assumptions
and warnings are listed at the bottom. The email and share
forms are in place but say plainly that nothing is sent or
stored yet. 114 tests pass and the production build
succeeds.

**Learned:** A per-IP rate limit kept in memory does
nothing on serverless, because each instance has its own
counter; the limits and budget need a shared store with
atomic updates. A spend cap only holds if each request
reserves its worst case before calling the model, since
the real token count is known only afterwards. Next.js 16
no longer gives the client IP on the request, and headers
like x-forwarded-for can be faked unless the host sets
them. Groq's structured output can't be streamed.

**Stuck on:** The intake has not been tested against live
Groq and Neon yet: the database, environment variables and
a dedicated Groq key still need to be set up. Routing still
never wins (same issue as Day 3). The lever chart is
dominated by the model change, so the other levers are hard
to see. Results don't update when the form changes until
the visitor recalculates. Old rate-limit rows are never
cleaned up.

**Tomorrow:** Set up Neon and Groq and test the intake
live. Build lead capture (store in Neon, send the report
email), the shareable report URL with its OG image, and
GitHub Actions CI (still not done). Deploy to Vercel and
start the remaining required docs.

## Day 5 — 2026-12-19
**Hours worked:** 4

**Shipped today:** Added saved reports and lead capture.
Clicking share or asking for the email now saves the
report: the server takes only the workload, removes the
free-text workload names, recomputes the results with the
engine and stores them with a random 22-character id, the
pricing catalogue version and the creation time. Leads
(email, company, role, spend band) go in a separate
private table that no public endpoint reads. A repeat
submission updates the same lead instead of adding one.

Connected Resend for the report email. The lead is always
saved before the email is attempted, and the visitor is
told exactly what happened: sent, not set up, daily limit
reached, failed, or couldn't be confirmed after a timeout.
Added per-IP limits on saving reports and leads, plus
daily email limits overall and per address, so the form
can't be used to flood someone's inbox.

Built the public report page at /report/[id]. The
dashboard renders on the server, with small client parts
for the email form and sharing. Added a copy-link button,
a not-found page for bad links, canonical URL, Open Graph
and X large-image card metadata, and a generated social
image showing annual savings and the cost reduction.
Workload names are stripped again whenever a report is
read, and tests check that no email or company name
reaches the page, metadata or image text.

Neon wasn't working for me during setup, so I switched
the database to Supabase, which the spec allows. This
meant replacing Neon's HTTP driver with a standard
Postgres driver (postgres.js); the tables and queries
didn't change. 141 tests pass and the production build
succeeds.

**Learned:** Sending the email and saving the lead have to
be separate steps with the lead saved first, otherwise an
email failure loses the lead. A timeout doesn't mean the
email wasn't sent, so the app can't claim either outcome.
Shared pages need care beyond the page itself: metadata,
the social image and the data Next.js sends to the
browser are all public too. Neon's serverless driver only
works with Neon, while a standard driver works with any
Postgres host.

**Stuck on:** Nothing is verified on a live deployment
yet. Supabase, Resend and the Vercel environment variables
still need to be set up, then the verification script run
against the deployed URL. A bad report link shows the
not-found page but returns HTTP 200 because the page
streams. GitHub Actions CI is still not set up.

**Tomorrow:** Finish the Supabase and Vercel setup, run
the migrations and the share-page check on the live URL.
Add GitHub Actions CI, run Lighthouse on the deployed
site, and write the remaining required docs.

## Day 6 — 2026-12-20
**Hours worked:** 4

**Shipped today:** Deployed the app to Vercel at
https://tokenwise-omega.vercel.app. Added GitHub Actions
CI that runs lint, type check and tests on every push to
main, after checking the same steps pass in a clean clone.
Wrote TESTS.md listing all 141 tests.

Lighthouse mobile on the live site scored 74 for
Performance (Accessibility, Best Practices and SEO 100),
below the required 85. Profiling showed two causes: the
plain-English box only appeared after its JavaScript ran
(about 3 s to the largest paint), and the whole form
rendered in one long task. I server-rendered the box and
split the form, Zod and the results into separate chunks
that load after the page appears. Locally the score went
from 70–78 to 83–90. After deploying, three Lighthouse runs
on the live site gave 78, 87 and 67 for Performance (still
100 for the other categories); the spread comes from load
on the machine running the test, so it needs confirming on
PageSpeed Insights.

Wrote the architecture overview (system diagram, data
flow, stack, cost and latency bounds, scaling to 10,000
reports a day), the README deploy steps and five
decisions, and drafts of GTM.md, UNIT_ECONOMICS.md,
METRICS.md and LANDING_COPY.md. CUSTOMER_CONVERSATIONS.md
holds public-discussion research because no interviews
were completed in time. Pushed everything; the first CI
run on GitHub passed.

Assumptions recorded (the brief asks for flagship, mid
and smallest per provider): DeepSeek and Groq each offer
only two priced production API models, so they have no
mid-tier model in the catalogue (see PRICING_SOURCES.md).
The database is Supabase Postgres, one of the backends the
brief allows.

**Learned:** A Lighthouse score can't be fixed by
guessing. Removing the whole form from the page showed it
cost about 600 ms of blocking time, and a CPU profile
showed the time was React rendering the form in one
uninterrupted task, not the size of the download. Moving
the largest visible element into the server-rendered HTML
mattered more than any bundle trimming. CI also needs
generated files a fresh checkout doesn't have: the type
check failed until it generated Next.js route types first.

**Stuck on:** Saving reports on the live site returns an
error (HTTP 500): the app reaches its database settings
but the first query fails, so lead capture and share
links don't work live yet. The cause needs the Vercel
logs; the likely fix is the Supabase transaction pooler
connection string plus running the migrations. Customer
interviews: 0 of 3 completed.

**Tomorrow:** Fix the live database connection and test
intake, email and a share link on the live site. Confirm
the Performance score on PageSpeed Insights. Write
RETRO.md, add screenshots and the demo video to the
README, review the business documents, and submit before
the deadline.
