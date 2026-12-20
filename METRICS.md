# Metrics

> Draft. Thresholds are assumptions to revisit after the first month of real data.

TokenWise is a tool people use a few times a year: when a bill jumps, a price changes or a budget
is due. Daily active users would punish it for being quick. What matters is whether visitors leave
with a savings estimate they trust, and whether the right ones talk to Meterline.

## North Star metric

**Qualified reports per week: saved reports showing more than $1,000 a month in savings.**

Why: it counts the moment the tool has done its job for a team that Meterline can help. A report
is only saved when someone shares it or asks for it by email, so it also signals trust. Every
other goal (shares, leads, calls) grows from it, and it can't be inflated by traffic that never
finishes the form.

## Three input metrics

1. **Report completion rate**: visitors who see results ÷ visitors who start the form. Measures
   whether entering a workload is easy enough, including the plain-English intake.
2. **Save rate**: reports saved (shared or emailed) ÷ reports shown. Measures trust in the result.
3. **Share-driven visits**: visits landing on a `/report/[id]` page, then starting their own
   report. Measures the growth loop.

## What I'd instrument first

Privacy-friendly event counts, without storing workload text or email addresses in analytics:

- form started, results shown (with the savings band: efficient / low / medium / high), report
  saved, share link created, email submitted, Meterline call requested;
- intake used, and its outcome (filled, each fallback reason, budget reached), which also shows
  whether the AI helper is worth its cost;
- visits to `/report/[id]`, and how many of those visitors go on to start a report.

Most of these already exist as server events (saved reports, leads with intent, intake outcomes
and daily budget use in the database), so the first step is a weekly query, not a new tool.

## What would make me change direction

- **Completion rate under 20%** after the first 500 visitors: the input is too hard. Lean harder
  on plain-English intake and usage-CSV import before any more marketing.
- **Fewer than 1 in 10 completed reports above $1,000 a month** of savings: we're attracting the
  wrong users for Meterline. Re-target the channels toward teams with bigger bills.
- **Qualified reports flat for 4 weeks while visits grow:** the tool is entertaining but not
  trusted. Look at where savings estimates disagree with what users expect, and fix the engine or
  the explanation before chasing traffic.
