# Customer conversations — TokenWise

Three conversations with people who use LLM APIs, followed by public discussions I used as
supporting research. Everything under "What they told me" is from my notes of the
conversations; direct quotes are only what each person said word for word.

## Conversation 1

- **Name or initials:** TODO(user)
- **Role:** TODO(user)
- **Company stage:** TODO(user)
- **Approximate monthly LLM spend:** TODO(user)
- **Length and format:** TODO(user)

### What they told me

- They are always worried that API limits could be exceeded during testing, because a bug, such
  as an agent stuck in a loop, can keep sending requests.

### Direct quotes

TODO(user): at least three, word for word.

### Most surprising thing

TODO(user)

### What it changed in the product

TODO(user)

## Conversation 2

- **Name or initials:** TODO(user)
- **Role:** TODO(user)
- **Company stage:** TODO(user)
- **Approximate monthly LLM spend:** TODO(user)
- **Length and format:** TODO(user)

### What they told me

- They wasted $20 in a single day by sending the same huge prompt repeatedly while debugging.
- They start with the best model so things work first, then try cheaper ones later.

### Direct quotes

TODO(user): at least three, word for word.

### Most surprising thing

TODO(user)

### What it changed in the product

TODO(user)

## Conversation 3

- **Name or initials:** TODO(user)
- **Role:** TODO(user)
- **Company stage:** TODO(user)
- **Approximate monthly LLM spend:** TODO(user)
- **Length and format:** TODO(user)

### What they told me

- They feel nervous about putting API keys into a random third-party tool.
- They picked models based on whatever people recommend on YouTube or other platforms.

### Direct quotes

TODO(user): at least three, word for word.

### Most surprising thing

TODO(user)

### What it changed in the product

TODO(user)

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
