# Model quality tiers

Which models are good enough for which task. The cost engine only recommends a model for a task
when it has a tier here that meets the user's quality requirement. Prices are separate, in
[PRICING_SOURCES.md](PRICING_SOURCES.md).

- **Machine-readable version:** [`src/data/quality-tiers.json`](src/data/quality-tiers.json).
  Tier values are the domain `QualityTier` (`frontier` / `strong` / `basic`) or `null` = unknown.
- **Models covered:** all 21 models in `src/data/pricing-catalog.json` (catalogue 2026-12-17).
- **Evidence checked:** 2026-12-17.

## What the tiers mean

| Tier       | Meaning                                                              | Satisfies requirement |
| ---------- | -------------------------------------------------------------------- | --------------------- |
| `frontier` | Best available quality for this task                                 | all three             |
| `strong`   | Clearly capable, measurably behind the leaders                       | "good enough", "cheapest that works" |
| `basic`    | Provider says the model is meant for this task; no benchmark ranks it | "cheapest that works" only |
| unknown    | Not enough evidence                                                  | **none**: the engine must not recommend it for this task |

Unknown is never treated as "probably fine". A model the user already runs is still their
baseline, whatever its tier.

## How placements were made

Rules are applied mechanically by evidence type, in this order. The first rule that produces a
tier wins.

1. **Task-specific leaderboard (`benchmark`).** Arena ratings are compared with the #1 model on
   the same board:
   - within **50** points of the leader → `frontier` (the leader is preferred about 57% of the time);
   - within **120** points → `strong` (about 67%);
   - further behind → no placement from this rule.

   For agentic work, the Artificial Analysis Intelligence Index is the task-specific benchmark
   (see below).
2. **General-capability proxy (`proxy-benchmark`).** Artificial Analysis Intelligence Index
   v5.0.2: **≥ 57** → `frontier`, **45–56** → `strong`, below 45 → no placement. This is used only
   when rule 1 gave nothing, and is labelled as a proxy because the index is not task-specific.
3. **Provider documentation (`provider-doc`).** If the provider (or host) explicitly names the
   task as an intended use, the model gets `basic`, never higher. Marketing adjectives ("frontier
   AI", "best-in-class") don't count. Documentation can't override a below-threshold score on the
   task's own benchmark (this only matters for agentic).
4. Otherwise **unknown**.

The thresholds (50 / 120 Elo points, 57 / 45 index points) are **engineering judgment**, not
something the sources define. Price, release date and model name played no part: a model is
not assumed to be better because it is newer or more expensive.

### Evidence used per task

| Task                      | Rule 1 evidence                                                                 | Notes |
| ------------------------- | ------------------------------------------------------------------------------- | ----- |
| Chat                      | Arena Text overall                                                              | Human preference on general prompts. |
| Classification/extraction | **none found**                                                                  | No public leaderboard covers these models for this task. Only proxy (rule 2) and docs (rule 3) apply. |
| Summarisation             | Arena Text, Longer Query category                                               | Proxy for summarisation: long prompts with supplied context. Not a summarisation-quality metric. |
| Code generation           | Best of Arena Text Coding and Arena WebDev                                      | WebDev's spread is wide (#1 leads #2 by 131 points), so few models pass on WebDev alone. |
| RAG/Q&A                   | Lower of Arena Longer Query and Arena Instruction Following                     | Both are proxies: answering from long supplied context and following instructions. No retrieval-grounding benchmark was used. |
| Agentic/multi-step        | Artificial Analysis Intelligence Index v5.0.2                                   | Most of its 9 evals are agentic or tool-use (AutomationBench-AA, Terminal-Bench 4.1, AA-Briefcase, FrontierCode-AA). |

## Placements

F = frontier, S = strong, B = basic, ? = unknown. Suffix: **p** = proxy (rule 2), **d** =
provider documentation (rule 3); no suffix = task-specific benchmark (rule 1).

| Provider  | Model                  | Chat | Classif./extract. | Summarisation | Code gen. | RAG/Q&A | Agentic |
| --------- | ---------------------- | ---- | ----------------- | ------------- | --------- | ------- | ------- |
| OpenAI    | GPT-6.3 Astra          | F    | Fp                | F             | F         | F       | F       |
| OpenAI    | GPT-6.2 Sol            | Fp   | Fp                | Fp            | Fp        | Fp      | F       |
| OpenAI    | GPT-6.1 Terra          | Sp   | Sp                | Sp            | Sp        | Sp      | S       |
| OpenAI    | GPT-6 Luna             | ?    | ?                 | ?             | ?         | ?       | ?       |
| Anthropic | Claude Fable 5.2       | F    | Fp                | F             | Fp        | F       | F       |
| Anthropic | Claude Opus 5.5        | F    | Fp                | F             | F         | F       | F       |
| Anthropic | Claude Sonnet 5.5      | Sp   | Sp                | Sp            | Sp        | Sp      | S       |
| Anthropic | Claude Haiku 5.5       | ?    | Bd                | ?             | ?         | ?       | ?       |
| Google    | Gemini 4 Carbon        | F    | Fp                | F             | F         | F       | F       |
| Google    | Gemini 4 Neon          | F    | Fp                | F             | F         | F       | F       |
| Google    | Gemini 4 Hydrogen      | S    | Sp                | F             | Sp        | F       | S       |
| Google    | Gemini 3.8 Flash       | S    | ?                 | F             | Bd        | F       | Bd      |
| Google    | Gemini 3.1 Flash-Lite  | ?    | Bd                | Bd            | ?         | ?       | Bd      |
| Mistral   | Mistral Large 4        | ?    | ?                 | ?             | ?         | ?       | ?       |
| Mistral   | Mistral Small 4        | ?    | ?                 | ?             | ?         | ?       | ?       |
| Mistral   | Ministral 3 (14B)      | ?    | ?                 | ?             | ?         | ?       | ?       |
| Mistral   | Ministral 3 (3B)       | ?    | ?                 | ?             | ?         | ?       | ?       |
| DeepSeek  | DeepSeek V4 Pro        | S    | ?                 | S             | ?         | S       | ?       |
| DeepSeek  | DeepSeek Flash         | ?    | ?                 | ?             | ?         | ?       | ?       |
| Groq      | GPT-OSS 120B           | ?    | ?                 | ?             | Bd        | ?       | ?       |
| Groq      | GPT-OSS 20B            | ?    | ?                 | ?             | ?         | ?       | Bd      |

## Evidence per model

Scores are as read on 2026-12-17. Arena pages are dated Dec 15, 2026. Leader ratings used for
the gap rule: Text 1549, Coding 1581, Longer Query 1550, Instruction Following 1535,
WebDev 1949. "AA" = Artificial Analysis Intelligence Index v5.0.2.

| Model             | AA  | Text | Coding | Longer Query | Instr. Following | WebDev | Docs |
| ----------------- | --- | ---- | ------ | ------------ | ---------------- | ------ | ---- |
| GPT-6.3 Astra     | 64  | 1549 | 1581   | 1531         | 1523             | 1949   | |
| GPT-6.2 Sol       | 57  | –    | –      | –            | –                | 1755   | |
| GPT-6.1 Terra     | 51  | –    | –      | –            | –                | –      | |
| GPT-6 Luna        | 28  | –    | –      | –            | –                | –      | "focused, high-volume tasks" (no task named) |
| Claude Fable 5.2  | 65  | 1507 | –      | 1517         | 1501             | 1817   | |
| Claude Opus 5.5   | 59  | 1504 | 1543   | 1521         | 1513             | 1818   | |
| Claude Sonnet 5.5 | 55  | –    | –      | –            | –                | 1771   | |
| Claude Haiku 5.5  | 37  | –    | –      | –            | –                | –      | "classification, extraction, and routing" |
| Gemini 4 Carbon   | 60  | 1528 | 1557   | 1550         | 1535             | 1758   | |
| Gemini 4 Neon     | 62  | 1511 | 1553   | 1529         | 1514             | 1758   | |
| Gemini 4 Hydrogen | 54  | 1495 | –      | 1514         | 1498             | –      | |
| Gemini 3.8 Flash  | –   | 1496 | –      | 1512         | 1493             | –      | "long-horizon software engineering, autonomous agents" |
| Gemini 3.1 Flash-Lite | – | –  | –      | –            | –                | –      | "agentic workflows, simple data extraction"; guide lists document summarization and routing as a classifier |
| Mistral Large 4   | 26  | –    | –      | –            | –                | –      | |
| Mistral Small 4   | 4   | –    | –      | –            | –                | –      | |
| Ministral 3 3B / 14B | – | –   | –      | –            | –                | –      | "Best-in-class frontier AI to the edge" (no task named) |
| DeepSeek V4 Pro   | 23  | 1458 | –      | 1472         | 1453             | –      | |
| DeepSeek Flash    | 41  | –    | –      | –            | –                | 1710   | |
| GPT-OSS 120B      | 4   | –    | –      | –            | –                | –      | Groq: "high-capability agentic use"; "Mathematical & Coding Tasks" |
| GPT-OSS 20B       | –   | –    | –      | –            | –                | –      | Groq: "cost-efficient deployment and agentic workflows" |

"–" = no rating visible for this exact model and version on that page.

### Task-specific reasoning and judgment calls

- **Classification/extraction:** every frontier/strong placement is a proxy. The assumption is
  that a model which scores well on a hard general index can also classify and extract. It is
  plausible, but **not** measured. The `basic` placements (Haiku 5.5, Flash-Lite) rest on the
  provider naming the task.
- **Gemini 4 Hydrogen and Gemini 3.8 Flash** are `strong` for chat (53–54 points behind the
  leader) but `frontier` for summarisation and RAG. These are different boards, not a
  contradiction.
- **Claude Fable 5.2 code generation** is a proxy `frontier`. Its WebDev rating (1817) is 132
  points behind GPT-6.3 Astra, and it has no visible Text Coding rating.
- **Gemini 3.8 Flash code/agentic** is `basic` from Google's description only. It isn't on the
  AA leaderboard.
- **GPT-OSS 120B agentic** is unknown, not `basic`. Groq's description claims agentic use, but
  its AA score (4) is below the threshold and documentation can't override the task benchmark.
- **GPT-OSS 120B code generation** is `basic` from Groq's stated use case. Groq also prints a
  self-reported SWE-Bench Verified 62.4%, but without harness or date it isn't comparable with
  leaderboard results and isn't used.
- **Higher tiers imply lower ones:** a `frontier` or `strong` model also satisfies "cheapest that
  works" (`tierMeetsRequirement` in `src/domain/quality.ts`).

## Missing or weak evidence

1. **Classification/extraction has no task-specific benchmark.** All rankings for it are proxies
   or provider claims.
2. **Summarisation and RAG use proxies** (Arena Longer Query and Instruction Following). No
   faithfulness, hallucination or retrieval-grounding benchmark was found covering these models.
3. **Six models are unknown on every task:** GPT-6 Luna, Mistral Large 4, Mistral Small 4,
   Ministral 3 3B and 14B, DeepSeek Flash. GPT-OSS 120B and 20B are unknown on all but one task.
   Arena shows them only as unscored chart labels, and their AA scores are absent or below 45.
   - **Product effect:** the engine can rarely recommend them, so "cheapest that works"
     downgrades will often land on Haiku 5.5 or Flash-Lite, or on no alternative at all.
4. **Artificial Analysis page reading was partly summarised.** Rows after GPT-6.1 Terra were
   out of score order on the page as read (Haiku 5.5 at 37 listed after Mistral Large 4 at 26),
   and two values look anomalous: DeepSeek V4 Pro 23 (below its cheaper sibling Flash at 41) and
   Mistral Small 4 / GPT-OSS 120B at 4. **None of these scores reaches a placement threshold**,
   so they only lead to "unknown", never to a higher tier. All values ≥ 45 come from the
   consistent top of the table. Re-check them on the live page.
5. **Version matching:**
   - Arena's "DeepSeek-V4-Pro" carries no version suffix; it's assumed to be the catalogue's
     V4-Pro-0813.
   - Arena Text's "DeepSeek-V4-Flash" and "GPT-6.1 Sol" are different versions from the
     catalogue models (V4.1-Flash-1214, GPT-6.2 Sol) and are **not** used.
6. **Arena shows only its top 15 per board** plus a cost-frontier list. Lower-ranked models have
   ratings that aren't visible, so "unknown" there means "not visible", not "poor".
7. **Reasoning-effort variants:** the leaderboards rate specific settings ("Max", "High",
   "xHigh"). The catalogue prices the base model at the standard tier. Quality at lower effort
   settings may be lower than these placements suggest.
8. **Not used:**
   - third-party aggregator sites (e.g. benchleader.com), because they disagree with each other
     and with the primary pages;
   - vals.ai SWE-bench (latest snapshot 2026-09-01 predates most catalogue models);
   - Arena's Agent Task Completion board (seen only through an aggregator).
9. **Open-weight status of GPT-OSS** still needs a developer citation (tracked in
   PRICING_SOURCES.md, not resolved here).

## Sources

| Id | URL | Used for |
| -- | --- | -------- |
| arena-text | https://arena.ai/leaderboard/text | Chat |
| arena-text-coding | https://arena.ai/leaderboard/chat/text/coding | Code generation |
| arena-text-longer-query | https://arena.ai/leaderboard/chat/text/longer-query | Summarisation, RAG |
| arena-text-instruction-following | https://arena.ai/leaderboard/chat/text/instruction-following | RAG |
| arena-webdev | https://arena.ai/leaderboard/code/webdev | Code generation |
| aa-intelligence-index | https://artificialanalysis.ai/leaderboards/models (version from https://artificialanalysis.ai/models) | Agentic; general proxy |
| doc-anthropic-models | https://platform.claude.com/docs/en/about-claude/models/overview | Haiku 5.5 |
| doc-google-gemini-3.1-flash-lite | https://aistudio.google.com/docs/models/gemini-3.1-flash-lite | Flash-Lite |
| doc-google-gemini-3.8-flash | https://aistudio.google.com/docs/models/gemini-3.8-flash | 3.8 Flash |
| doc-groq-gpt-oss-120b | https://console.groq.com/docs/model/openai/gpt-oss-120b | GPT-OSS 120B |
| doc-groq-gpt-oss-20b | https://console.groq.com/docs/model/openai/gpt-oss-20b | GPT-OSS 20B |
| doc-openai-gpt-6-luna | https://developers.openai.com/api/docs/models/gpt-6-luna | Luna (no task named) |

All checked on 2026-12-17. Also read with nothing placement-relevant found: the GPT-6.1 Terra,
Gemini 4 Hydrogen, Mistral Large 4, Mistral Small 4 and Ministral 3 model pages (URLs in
`src/data/pricing-catalog.json`).

## Updating

Placements are produced from recorded evidence by fixed rules. To update: re-read the sources
above, change the recorded scores, and re-apply the rules. Change a threshold only together with
this document, and say why.
