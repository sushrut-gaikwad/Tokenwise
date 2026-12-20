# Go-to-market

> Draft. Figures marked **(assumption)** are planning guesses, not measurements.

## Target user

**The engineering lead or founding engineer at a seed to Series B software company** whose product
has an LLM feature in production and whose LLM API bill is somewhere between $1,000 and $50,000 a
month. They chose a model at launch, it worked, and nobody has revisited it since. They own the
bill but not a finance team, and they don't have a week to benchmark alternatives.

Not the target: hobbyists, or large companies whose platform team already runs model evaluations.

## The moment they need it

Something just made the bill visible:

- the monthly invoice jumped after a launch or a usage spike;
- the CEO or an investor asked "why is our OpenAI bill so high?";
- a provider released a cheaper model or changed prices;
- they're preparing a budget or a board deck and need a number for AI costs.

What they search for: "reduce OpenAI API costs", "GPT vs Claude vs Gemini price per token",
"prompt caching savings", "batch API discount", "LLM cost calculator". Our share pages and the
calculator should answer exactly those questions.

## Where they spend time

- **Hacker News** (front page and Show HN): engineers who build on APIs and argue about cost.
- **Reddit:** r/LLMDevs, r/LangChain and r/SaaS, where threads about runaway API bills already
  appear (see `CUSTOMER_CONVERSATIONS.md`).
- **X:** AI engineers who post model launches and price comparisons.
- **Provider communities:** the OpenAI Developer Community forum and providers' Discord servers,
  where pricing changes are discussed the day they land.
- **Newsletters and podcasts for AI engineers**, such as Latent Space.

## First 100 users in 30 days, no paid budget

1. **Week 1: launch where the pain is discussed.** A Show HN post ("I built a free tool that tells
   you which cheaper LLM does the same job, with sources for every price") and posts in r/LLMDevs
   and r/LangChain that share a worked example rather than a link. The brief's own example (a
   support bot on a frontier model, 40k chats a month, plus a nightly job tagging 200k tickets)
   comes out at about **$3,280 a month today versus $151 a month optimised** in TokenWise, with
   token counts I assumed for illustration. Concrete numbers like that get clicks.
2. **Answer existing threads.** Search Reddit, HN and the OpenAI forum for recent "API bill too
   high" threads and reply with a share link to a report that models their described workload.
   Useful replies, not spam: one per thread, only where the tool answers the question.
3. **Price-change posts.** Each time a provider changes prices, post a share link showing what the
   change means for a typical workload, the same day. Pricing changes are news in these
   communities.
4. **Direct outreach to 30 teams** that publicly describe their LLM stack (engineering blogs,
   launch posts): run their described workload through TokenWise and send them the report link.
5. **The growth loop.** Every report has a public URL with an Open Graph image of the savings.
   People share "we could save $X a year" in Slack and on X; each share brings the next visitor.

Target: 100 people who complete a report **(assumption: roughly 1 in 4 visitors finishes a
report, so about 400 visitors)**.

## A channel only Meterline can use

Meterline runs a routing gateway, so it sees **which models its customers' traffic actually goes
to, and when providers change prices**. It can email every saved-report owner when a price change
affects their stack ("Haiku just got cheaper: your report now saves $X more"), and it can show
prospects anonymised, aggregate before-and-after numbers from real gateway traffic. Nobody without
the gateway has that data. The price-drop signup on the results page is the start of this list.

## Good week-1 numbers (assumptions to beat)

| Metric | Week 1 target |
| --- | --- |
| Visitors | 1,000 |
| Completed reports | 250 |
| Reports shared (share link created) | 25 |
| Emails captured | 40 |
| Reports with savings over $1,000/month | 20 |
| Meterline calls requested | 3 |

If completed reports are under 10% of visitors, the input form is the problem, not distribution.
