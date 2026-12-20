# Customer conversations — TokenWise

Three conversations with people who use LLM APIs, followed by public discussions I used as
supporting research. Everything under "What they told me" is from my notes of the
conversations; direct quotes are only what each person said word for word.

## Conversation 1 — Akash

- **Name:** Akash
- **Role:** Software tester
- **Company stage:** Large multinational company (MNC)
- **Approximate monthly LLM spend:** $30–$50
- **Length and format:** Phone call, 5–10 minutes

### What they told me

- They are always worried that API limits could be exceeded during testing, because a bug, such
  as an agent stuck in a loop, can keep sending requests.

### Direct quotes

> "Generally I know about the structing of the code and how the apis are used, but I have to be very careful in adjusting the parameters so I dont ruin the limits."

> "Automated testing can exhaust all the limits if not handled properly."

> "So just if I could knew if something wrong before I perform the actual operation"

### Most surprising thing

His worry isn't the size of the monthly bill, which is small, but a single run going wrong:
automated tests, or an agent caught in a loop, using up the account's limits before anyone
notices. What he wants is a warning *before* he runs something, not a report afterwards.

### What it changed in the product

It confirmed the core idea of TokenWise: estimate what a workload will cost before running it,
from requests per month and tokens per request, rather than finding out from the bill. It did
not change the product itself. A check that flags a workload likely to hit a provider's rate or
spending limits before it runs is recorded as a future idea, not built.

## Conversation 2 — Sankalp

- **Name:** Sankalp
- **Role:** Developer, personal project
- **Company stage:** Personal project
- **Approximate monthly LLM spend:** $10–$20
- **Length and format:** Phone call, 5–10 minutes

### What they told me

- They wasted $20 in a single day by sending the same huge prompt repeatedly while debugging.
- They start with the best model so things work first, then try cheaper ones later.

### Direct quotes

> "When I was new to using the llm apis , I did almost everything on my own"

> "Once while debugging a code I lost almost 20$ dollors without my understanding."

> "I was very sad and frustrated at the same time, thank god! there was the limit set so didnt get my credit card bill to the sky."

### Most surprising thing

The money was lost while debugging, not in production, and he only realised afterwards. What
saved him was a spending limit he had set with the provider, so the most valuable protection was
a simple hard cap, not a smarter model choice.

### What it changed in the product

It confirmed two choices already in TokenWise. First, the "Repeated prefix" field and the prompt
caching lever exist for exactly his case: the same large prompt sent again and again is the part
of a bill that caching makes cheaper. Second, TokenWise's own AI helper runs under a hard daily
spending cap, the same kind of protection that saved him. His habit of starting with the best
model and moving to cheaper ones later matches the quality requirement in the form and the
"test it on your own prompts before switching" notes in the results.

## Conversation 3 — Vivekanand

- **Name:** Vivekanand
- **Role:** Developer, personal project
- **Company stage:** Personal project with real users
- **Approximate monthly LLM spend:** $10–$20
- **Length and format:** Phone call, 5–10 minutes

### What they told me

- They feel nervous about putting API keys into a random third-party tool.
- They picked models based on whatever people recommend on YouTube or other platforms.

### Direct quotes

> "I used the paid APIs only once when I was developing a project for real users."

> "I watched many youtube videos and articles to get the right way to do it, was a bit scared of sharing api keys on third party sites."

> "And if I were about to use any app to track my apis , i would be cautious on giving them any keys"

### Most surprising thing

Trust decides whether he would use a tool like this at all. He chose models from YouTube videos
and articles rather than from benchmarks, and he would hesitate to use any cost tool that asked
for his API keys.

### What it changed in the product

TokenWise never asks for API keys: you describe your usage instead of connecting an account. That
wasn't stated anywhere on the page, so after this conversation the landing page now says
"No API keys needed" in the row under the main buttons. His reliance on videos and articles also
supports showing a public benchmark or provider document behind every quality rating, so a
recommendation doesn't depend on whoever he happened to watch.

---

# Supporting research: public discussions

**Research date:** 20 December 2026
**Method:** Secondary research from public developer discussions

Before the conversations above, I reviewed public discussions about LLM API spending. The three
cases below follow the interview-note structure where the sources allow, but they are not
interviews I conducted. Unknown details are marked. Quotes are attributed to the original posts;
reported outcomes are self-reported, not independently verified. Product implications describe
how the evidence supports or challenges the design.

### Case 1 — Choosing smaller models for simpler workloads

- **Source:** [Spent 2.500.000 OpenAI tokens in July. Here is what I learned](https://www.reddit.com/r/LLMDevs/comments/1mkvbrc), r/LLMDevs, 8 August 2025.
- **Participant:** Public Reddit contributor; name and initials not established.
- **Role:** Contributor describing API usage at BabyLoveGrowth.ai and Samwell.ai; exact job title unknown.
- **Company stage:** Not disclosed.
- **Approximate monthly LLM spend:** Not disclosed in dollars. The post title reports 2.5 million OpenAI tokens in July.

#### Direct quotes

> Just wrapped up a pretty intense month of API usage at babylovegrowth.ai and samwell.ai and thought I'd share some key learnings that helped us optimize our costs by 40%!

> We were initially using GPT-4.1 for everything (yeah, I know 🤦‍♂️), but realized it was overkill for most of our use cases.

> Nano was powerful enough for majority of simpler operations (classifications, ..)

#### Most surprising finding

The contributor reports a 40% cost reduction and describes replacing an unnecessarily capable model with GPT-4.1 nano for simpler workloads. A team's choice of default model can therefore be a source of avoidable expense, even without changes to traffic or infrastructure. The reported reduction is a historical outcome, not a guarantee for other workloads.

#### Product implication

This supports TokenWise's task-specific model quality tiers and full-model-switch recommendations rather than a generic cheapest-model ranking. The calculator should identify eligible alternatives, show their estimated costs and explain trade-offs. A developer still needs to evaluate the proposed replacement on representative real inputs before migrating; the model's low price alone does not establish suitability.

**What TokenWise does today:** for each workload line it recommends the cheapest model whose
sourced quality tier for that task type meets the stated requirement, and shows the top three
options with price, tier and trade-off. Models with no public rating for a task type are never
recommended for it, and a warning appears when a recommendation rests on a general-capability
index rather than a task-specific benchmark (`MODEL_TIERS.md`).

### Case 2 — LLM expenditure across several projects

- **Source:** [For AI devs and AI startups](https://news.ycombinator.com/item?id=47319843), Hacker News.
- **Participant:** CostSentryAI (public username displayed as CostsentryAI).
- **Role:** Contributor reporting operation of several projects; exact job title unknown.
- **Company stage:** Not disclosed.
- **Approximate monthly LLM spend:** More than USD 2,000 across projects using OpenAI, Anthropic and AWS Bedrock, according to the author.

#### Direct quotes

> Running several projects that collectively hit $2k+/mo in API costs

> Model routing cut costs 55%

> Prompt compression saved 70% on my most called endpoint

#### Most surprising finding

The author reports finding substantial overspending through periodic audits. The claimed savings span multiple techniques, including routing, compression, retry deduplication and semantic caching. The percentages measure different changes and workloads, so they cannot be added together to produce an overall savings prediction. The cost claims and the author's professional identity are not independently confirmed.

#### Product implication

This is an example of the spending profile Meterline could target: operators with recurring multi-provider LLM expenses and enough usage for optimization to have commercial value. TokenWise should make a potential monthly and annual savings figure easy to understand, while clearly explaining the assumptions behind each recommendation. Its results should distinguish ordinary optimization opportunities from Meterline's hypothetical additional discount. Prompt compression and retry deduplication are promising future research directions, not capabilities claimed for the current MVP.

**What TokenWise does today:** the results page leads with current monthly spend, optimised
monthly spend and annual savings. Meterline's 20% committed-capacity discount is shown
separately and labelled hypothetical, and savings above $1,000 a month surface a Meterline call
to action. Prompt compression, retry deduplication and semantic caching are not modelled.

### Case 3 — When routing to a cheaper model increases costs

- **Source:** [Does prompt caching make routing to a cheaper model pointless?](https://www.reddit.com/r/LLMDevs/comments/1x57ywp/does_prompt_caching_make_routing_to_a_cheaper/), r/LLMDevs, 13 October 2026.
- **Participant:** Public Reddit contributor; name and initials not established.
- **Role:** Contributor describing a model router their team built; exact title unknown.
- **Company stage:** Not disclosed.
- **Approximate monthly LLM spend:** Not disclosed. The author reports per-request costs of approximately USD 0.011 for a large model with a cache hit and USD 0.020 for a small model with a cache miss on a typical short-answer request.

#### Direct quotes

> We built a router last year that sends easy requests to a small model and hard ones to the big one.

> On most requests, the small model now costs us more.

> The small model still wins on long answers. Output is where it’s cheapest next to the big model and caching doesn’t help output at all.

#### Most surprising finding

The author describes a repeated 18,000-token prefix and irregular traffic to the small model. The larger model benefits from frequent cache hits, while the smaller model's cache often expires between requests. This can reverse the expected cost advantage of routing to a cheaper model.

#### Product implication

This directly supports comparing stay, full-switch and partial-routing strategies using their own estimated cache hit rates and model-specific prices, instead of summing independent savings percentages. TokenWise should treat cache hit rates and routing splits as explicit scenario assumptions, not measured facts. It should preserve the current-model option and explain when switching is not worthwhile.

**What TokenWise does today:** the engine compares staying, a full switch and partial routing as
alternatives and picks the cheapest; it never adds their savings together. Each model's cache hit
rate is estimated from the requests that model would receive and its cache lifetime (capped at
90%), so a model that gets only a slice of the traffic gets a lower hit rate, which is the effect
this post describes. The routing split (30%) is a stated assumption, not a measurement. The
current model is always listed, and a line keeps it when nothing cheaper qualifies. Because
routed requests must meet the same quality requirement, routing currently never beats a full
switch, so its saving shows as $0.

### Additional supporting discussions

| Source | Observed challenge | Implication |
|---|---|---|
| [Why is calculating LLM cost not solved yet?](https://www.reddit.com/r/LLMDevs/comments/1r6dw99/why_is_calculating_llm_cost_not_solved_yet/) | Pricing maintenance and discrepancies between estimated and billed expenses | Versioned, source-backed pricing; transparent limitations |
| [How are you handling LLM costs in production? What's actually working?](https://www.reddit.com/r/LangChain/comments/1rtqraf/how_are_you_handling_llm_costs_in_production/) | Unnecessarily expensive default models and missed batch opportunities | Compare eligible model alternatives and batch scenarios |
| [Is anyone else's AI API bill getting out of hand?](https://www.reddit.com/r/SaaS/comments/1x9scqd/is_anyone_elses_ai_api_bill_getting_out_of_hand/) | Inference expenses increasing as product usage grows | Target growing AI SaaS teams and show annualized savings |

### Limitations

These discussions are qualitative evidence of potential customer pain points. They do not establish market size, willingness to pay, the typical savings achievable, or how representative the contributors are. Identifying details and monthly spending are not inferred when absent. No source was contacted by me for the purposes of these three case notes, and no direct interview duration is claimed.

They complement, and don't replace, the three conversations at the top of this file.
