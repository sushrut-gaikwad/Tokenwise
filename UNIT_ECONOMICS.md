# Unit economics

> Draft. Meterline is fictional, so every business figure below is an **assumption**, chosen to
> be round and easy to check. Change an input and the maths still works.

## What a converted customer is worth

| Input | Value | Why |
| --- | --- | --- |
| Customer's LLM spend through Meterline | $10,000 / month | Middle of the target range in `GTM.md` (assumption) |
| Discount Meterline gives (from the brief) | 20% off list price | Brief |
| Meterline's gross margin on that spend | 8% | Committed capacity is bought in bulk below what Meterline charges; the margin is the spread (assumption) |
| Average customer lifetime | 24 months | Annual contracts, most renew once (assumption) |

- Revenue per customer: $10,000 × 0.8 = **$8,000 a month** (after the 20% discount), or $96,000 a
  year.
- Gross profit per customer: $8,000 × 8% = **$640 a month**, $7,680 a year.
- Lifetime gross profit (LTV): $640 × 24 = **$15,360**.

Smaller customers matter less: at $2,000 a month of spend, LTV is $3,072.

## Customer acquisition cost by channel

TokenWise itself costs little to run. The intake LLM costs at most about $0.0026 per call (see
`ARCHITECTURE.md`), and the daily cap stops it at $5 a day. Hosting, database and email are on
free tiers at launch volumes. So CAC is mostly **people's time**, valued at $100 an hour
(assumption).

| Channel (from `GTM.md`) | Effort per month | Customers per month (assumption) | CAC |
| --- | --- | --- | --- |
| Show HN and Reddit posts | 10 hours = $1,000 | 1 | $1,000 |
| Replying to existing threads | 15 hours = $1,500 | 1 | $1,500 |
| Price-change posts | 5 hours = $500 | 0.5 | $1,000 |
| Direct outreach with a prepared report | 20 hours = $2,000 | 2 | $1,000 |
| Sales calls for every channel above | 2 hours a call, about 4 calls per customer = $800 | — | add $800 to each |

Blended CAC is roughly **$1,800–$2,300** per customer, against an LTV of $15,360 at $10,000 a
month of spend: LTV/CAC of about 7. At $2,000 a month of spend, LTV/CAC falls to about 1.5, which
is why the Meterline call is only offered above $1,000 a month of savings.

## Conversion rates needed

Funnel: report → email captured → call booked → paying customer.

| Step | Rate needed (assumption) |
| --- | --- |
| Completed report → email | 15% |
| Email → call booked (only high-savings reports are offered a call) | 10% |
| Call → paying customer | 25% |

Report → customer: 0.15 × 0.10 × 0.25 = **0.375%**, about 1 customer per 267 reports.

Profitability check per 267 reports: one customer worth $15,360 lifetime against roughly $2,000
of acquisition effort and under $1 of LLM cost. The funnel is profitable as long as report →
customer stays above about **0.05%** (1 in 2,000 reports), because $15,360 ÷ $2,000 ≈ 7.7 and
0.375% ÷ 7.7 ≈ 0.05%.

## What would have to be true for $1M ARR in 18 months

ARR here means Meterline's revenue from customers TokenWise brought in.

- Each customer at $10,000 a month of spend pays $96,000 a year. **$1M ARR ≈ 11 customers.**
- At 0.375% report → customer, 11 customers need about **2,900 completed reports**: about 160 a
  month over 18 months.
- At a 25% visitor → report rate, that's about **650 visitors a month**.

That looks achievable, so the real risks are elsewhere:

1. **Customer size.** If the typical converted customer spends $2,000 a month, not $10,000, it
   takes about 53 customers and 14,100 reports. Targeting matters more than traffic.
2. **Call → customer rate.** Committed-use contracts need trust; if only 10% of calls convert,
   reports needed rise 2.5×.
3. **Savings must be real.** If customers find the estimated savings don't hold after migration,
   conversion and referrals stop. That's why every price is cited and every assumption is shown.

**Measure first:** the margin on committed capacity, the size of customers who request a call, and
the call → customer rate. Those three inputs change the answer most.
