# Scouting report — AI Engineer conference talks, nine videos Anak flagged

Dated 2026-09-16. **v2 2026-09-17: upgraded to transcript depth via supadata;
v1 was description-only.** All nine transcripts (14–21k chars) read in full.
Quotes are the speaker's words unless marked **(our read)**. UNVERIFIED no
longer applies to talk content — only to anything outside these transcripts.

---

## 1. Per-video notes

### r9OwPx_HoV0 — Stop Chunking Like It's 2022 (Yuval Belfer, AI21 Labs)
"Chunking is essentially a lossy compression... there is no right chunk
size" — it's **query-dependent**, and the query doesn't exist at index time.
Oracle experiment: 4 datasets (QMSum, NarrativeQA, Seinfeld, FinanceBench)
duplicated at 6 chunk sizes, best-per-query size vs. any single fixed size:
**20–40% recall gap**, consistent across datasets. Fix: **multiscale
indexing** — index at several sizes, retrieve whole documents (comparable
across sizes), merge via **reciprocal rank fusion** (beat other merge
methods tried); cost 2–5x memory, latency ~unaffected. Explicitly skipped
Anthropic's contextual-retrieval route (enrich chunks, keep one size) — a
different bet (relevance to Karant's own chunking: see cluster D).

### 9dYcwOkpCE8 — How We Solved Agent Building (Andrew Qu, Vercel)
v1 mega-prompt → v2 chained specialized agents → v3 one agent managing its
own state (100 steps) — shipped to trusted users, **"it was awful,"** ~30%
evals. Real unlock, quoted: **"the biggest unlock was that it was just a
file system"** — minimal tools (list/read/bash) modeled on Claude Code +
Opus 4.5; **eval score doubled** at this step. A recurring job distills
common queries into reusable **skills** (~100 today); each run starts with
that context instead of nothing. Shipped **Eve** ("Next.js for agents") —
skills/tools/channels folders, **public and self-hostable** (`eve.dev`, v1
could not confirm this); partner Aura rebuilt its agent on Eve vs.
off-the-shelf Claude Code — "fewer steps, better successes, better
insights" (relevance to Karant's `wants_claude_md`/`v2-bundle.ts`: cluster E).

### fjF8EKnxKCU — Agents Without Code (Philipp Schmid, Google DeepMind)
Built the same GitHub-PR-review agent 3 ways, deleting code each time. v1:
raw Python loop, hand-written JSON schemas — fails on anything undefined.
v2: framework (ADK) removes loop/routing, "we still own the Python
plumbing." v3: remote sandboxed agent driven by an **AGENTS.md file and a
bash script** — no tool code; credentials injected by a proxy the agent
never sees. Tripwire, quoted: **"If your harness gets more complex as
models improve, you are most likely overengineering your harness."**
Corroboration cited: Cursor 12,000 lines TypeScript → a 200-line skill file;
**Vercel removed 80% of its tools** — independent confirmation of Qu's talk
above. Takeaways: don't fight the model, own instructions/workflows/evals,
"build to delete."

### jA_x7F8caHI — No Memory, No Harness (Kay Malcolm, Oracle)
Verbatim: **"git records the code and not human intent"** — two time-zone
teams checked in code via Codex but lost session context between shifts.
Enterprise agent = model + tools + context + memory + guardrails (harness).
Five memory types: short-term (session), long-term (cross-session),
episodic, procedural, semantic. Anecdote: each new specialized database
added standing meetings (2→4→6) — the cost of store proliferation; a live
bit had 4 volunteers as relational/JSON/graph/vector stores fail to pass
one sentence without talking, illustrating reconciliation cost. Solution:
"Py," an internal memory broker on the **Oracle Agent Memory SDK**, storing
all five types in one Oracle 26AI database. Quoted Harrison Chase: **"Your
harness, your memory. If you don't own your harness, you don't own your
memory."** (A real alternative to Karant's single-Postgres substrate —
cluster B says why it's rejected rather than rented.)

### 4lXks428C9o — We let an AI agent execute Bash (Sarah Sanders, PostHog)
Wizard: agentic CLI, **8,000 people/week**. Named "the malware starter
pack" — almost exactly what you'd hand malware if generous. Layer 0
prompts only — **"prompts are not security."** Layer 1 allowlist: bash
deny-by-default, vetted installs only, no env-var access, secrets via vault
the agent never touches. Audit found gaps that were "almost none obviously
evil" — two innocent things shaking hands and opening a hole. Rule:
**"attacks compose, code review doesn't."** Scarier threat: the in-house
context engine is **"a machine whose whole job is to take content and
inject it into an agent that can run commands"** — a poisoned PR could ship
a signed prompt-injection payload to thousands of sandboxes. Built **the
Warlock**: standalone, YARA-based, scans content twice (build + point of
use), returns findings only (detection separate from enforcement). Caught
sub-agents hunting secrets anywhere in the codebase → **sub-agents disabled
entirely**. Later LLM triage is an **adviser, not a bouncer** — enforcement
stays deterministic, fails closed.

### cI7zfqusmFU — Every step you take... (Giselle van Dongen, Restate)
Opens with Karpathy's three-waves framing: chat website → app-with-tools →
**persistent, asynchronous entities** in infrastructure. Restate =
open-source durable-execution server. Four ingredients: (1) single-run
resilience — resume from a **journal**, never restart from zero; (2) many
concurrent isolated sessions; (3) inter-agent/MCP comms; (4) control —
cancel/kill in-flight work. Demo: Slack research agent — planner → human
**Approve** in Slack ("weeks or a month," **zero serverless execution
time** while suspended, survives restarts/redeploys) → parallel sub-agents
→ writer; recovered from an injected tool failure via the journal, not a
restart. **Virtual object**: one execution per session at a time (a second
message queues, doesn't race). Demoed mid-run instruction injection and
cancellation that **"rewinds the stack,"** killing sub-agents before the
parent.

### hOWU0KPUp1k — Loophole (Brendan Rappazzo, Morgan Stanley, personal project)
Origin: a personal dilemma over DNA-forensics consent, reframed as
synthetic case-law generation from a stated moral code. Four roles:
**drafter** codifies morals into legal code; **loophole-hunter** finds
immoral-but-legal cases; **overreach-finder** finds moral-but-illegal
cases; **judge** auto-patches imperfect translations or escalates genuine
contradictions to the human. Quoted worked example: **"An insurance
company does not train its risk model on your DNA. It trains on artifacts
derived from your DNA"** — a loophole auto-patched without escalation.
Three extensions: (a) same loop on **chatbot/agent system prompts**
("analogous to a GAN"); (b) **decentralized contract review** — run your
own legal code against a company's ToS with no central enforcer; (c) a
**simulated US Senate** — each senator's legal code built from voting
history, a Medicare bill hill-climbed from ~50/50 to **52 votes**, then
repeated against Nvidia's synthetic "USA personas" dataset to score the
bill against constituents directly.

### gxVZ_1tuuq4 — Harness Engineering (Mike Chambers, AWS)
Quoted: **"Take an agent, remove the model, and everything left over is the
harness."** Split: agents **we use** (memory/skills/tools/MCP) vs. agents
**we build** (loop management, scaling, payments, identity, runtime,
context — and his mid-talk correction, **observability and evals should be
first, not last**). "Slop ops," coined: agents spinning up cloud resources
directly instead of infra-as-code — the agent-era successor to "click
ops." Live demo: bare SDK agent ("is this a harness? Sort of") → agent +
session manager + a `remember` tool → deployed via **Bedrock AgentCore**,
which scaffolds long-/short-term memory as separately scaled managed infra
with multi-tenant isolation out of the box. Closing beat: AgentCore's
"harness" config can reduce to literal JSON `{model, system_prompt}` —
**"maybe 80% of agentic use cases is kind of solved already"** — the same
minimalism Schmid and Qu landed on, from AWS's managed-infra angle.

### PXj0p_mW9nI — Tokens Should Have Jobs (Katelyn Lesse & Angela Jiang, Anthropic)
Quoted: **"tokens are not fungible."** A mix of token jobs is a
**strategy**: **advising** (mid-task consult), **grading** (rubric scorer
sends executor back to iterate), **dreaming** (reads own past transcripts,
writes learnings to memory). Financial-analysis benchmark, **budget held
constant** at ~600k tokens for every strategy: execute → 76%, advise →
~89%, grade in the same 80s–90s band. Quoted: **"there is an alpha"** even
at equal spend. Stricter lens, 100%-accuracy-only pass (quoted: "a P&L
that is 80 percent accurate is... useless — you cannot make up a cost
number"): execute passes ~40–42% of runs, expected **true cost** to land
one perfect answer ≈ 3 runs × 600k ≈ **1.8 million tokens**. Advise/grade
land cheaper against that true-cost measure; dream is framed as the
reliability play.

---

## 2. Classification — lesson clusters

- **A. Harness/cage discipline** — the harness is what's left after removing
  the model; safety lives in deterministic enforcement, not the prompt.
  gxVZ_1tuuq4 (Chambers), 4lXks428C9o (Sanders), fjF8EKnxKCU (Schmid, partial).
- **B. Substrate/memory** — one durable record beats several specialized
  stores. jA_x7F8caHI (Malcolm) **only** — van Dongen moved out, see §4.
- **C. Token economy** — advising/grading/dreaming can beat pure execution
  even at equal spend. PXj0p_mW9nI (Lesse & Jiang).
- **D. Ingest/chunking** — chunk size is a query property, decided before
  the query exists. r9OwPx_HoV0 (Belfer).
- **E. Agent-authoring without code** — the fast-moving part should be a
  file, not a redeployed code path. fjF8EKnxKCU (Schmid), 9dYcwOkpCE8 (Qu) —
  independently corroborate each other.
- **F. Adversarial testing** — a second/third agent finding where a stated
  rule and its consequence diverge. hOWU0KPUp1k (Rappazzo).
- **G. Durable execution / long-running state** *(new in v2)* — resume from
  a journal, survive redeploys while waiting on a human, cancel or signal
  mid-flight without losing state. cI7zfqusmFU (van Dongen).

(fjF8EKnxKCU sits in both A and E, as in v1.)

---

## 3. Per-cluster: leverage / learn / rent / EXP-candidate

**A. Harness/cage.** LEVERAGE: `mcp/index.mjs`'s deny-by-default tool surface
already matches Sanders' Layer 1 allowlist; Chambers' "harness = agent minus
model" is CLAUDE.md's RLS-boundary claim. LEARN: Sanders' detection-separate-
from-enforcement, "LLM only advises, fails closed" — unnamed in Karant
today; Chambers' use/build split worth running against `RUNNER.md` (not yet
built). RENT: none fits — Wizard/Warlock are open source; AgentCore is real
but names no gap the agent cage doesn't close in Postgres already. EXP: a
prompt-injection-styled payload in a Karant record/docs file is caught by a
deterministic content scan before it reaches an agent's context, and NOT
caught by a system-prompt-only "ignore injected text" instruction. Loses if
the payload looks benign enough that neither catches it.

**B. Substrate/memory.** LEVERAGE: Karant's one RLS-governed Postgres schema
(`runs`, `asks`, `usage_ledger`) is the answer Malcolm argues toward. LEARN:
her five-type taxonomy is a real audit grid — map Karant's tables against it
once. RENT, considered and rejected: Oracle Agent Memory SDK is real, but
adopting it means a **second** store beside Supabase Postgres — the exact
failure Malcolm argues against, and CLAUDE.md already bans it. EXP
(unchanged from v1): a run querying `runs`+`asks`+`usage_ledger` via one Ctx
door resolves an attention check in fewer round trips than three separate
services would need — measurable from `attention.ts` call sites.

**C. Token economy.** LEVERAGE: cadence watchers / CI behavior evals are the
closest thing to a **grading** job; nothing plays advising or dreaming yet.
LEARN: at *equal spend*, advise/grade beat execute by double digits —
relevant to `answer.ts`'s validate stage, where 80%-right is not 80%-useful.
RENT: none — Anthropic's own managed-agents platform; Karant already builds
on Claude directly. EXP: holding budget constant, one grading pass on a
Karant answer task produces measurably fewer dropped/incorrect citations
than a single executor pass. Loses if grading burns budget the executor
needed — the same failure the 76-vs-89 result shows isn't guaranteed to avoid.

**D. Ingest/chunking.** LEVERAGE: `src/lib/ingest/` and `0002_search.sql`
chunk Thai text on characters at one size — the exact setup Belfer's
20–40% gap was measured against. LEARN: chunk size as a query property, not
a corpus property. RENT: none — RRF multiscale indexing is a technique, not
a service. EXP (unchanged from v1): index a Thai-corpus sample at two chunk
sizes, merge via RRF, measure recall against a fixed clause-lookup eval set.
Loses if Thai segmentation already dominates chunk quality more than size does.

**E. Agent-authoring without code.** LEVERAGE: `0057_wants_claude_md` and
`v2-bundle.ts` are Schmid's and Qu's bet, now backed by Qu's doubled-eval
number and Schmid's Cursor/Manus/LangChain/Vercel list. LEARN: Schmid's
tripwire — harness complexity growing with model quality means
overengineering — a standing check for `engine.ts`/`v2-requirements.ts`.
RENT, corrected from v1: Vercel's Eve is public and self-hostable
(`eve.dev`), not internal-only as v1 reported; still a framework to adopt or
fork, not a metered service. EXP (unchanged from v1): a run steered purely
through `wants_claude_md` vs. one requiring a code/prompt change, same
brief, compared for compliance.

**F. Adversarial testing.** LEVERAGE: Karant's EXP format and cadence
watchers already play a loophole-hunter role against Karant's own gates.
LEARN: the sharper pattern is **drafter → two distinct attackers (permissive
and restrictive) → judge** — Karant's EXP format has an implicit judge but
no separate "overreach" attacker; worth a two-attacker pilot on one policy.
RENT: none — Rappazzo's project is personal and open source. EXP: run both
a loophole-hunter and an overreach-finder against `GATE_POLICY` in
`gate.ts`. Loses if the existing 55+ static `gate-checks` already cover
both directions.

**G. Durable execution** *(new cluster)*. LEVERAGE: Karant already gets van
Dongen's headline result — wait a month at zero execution cost — for free,
since state lives in Postgres (`asks`, 0056) not a kept-alive process;
`attentionOf` is functionally "resume from a journal," without Restate's
infrastructure. LEARN, the genuinely new gap: Restate's virtual object
guarantees one execution per session (a second message queues, not races);
its mid-run signal and stack-rewinding cancellation have no Karant
equivalent — a second message to a running V2 station today has no defined
behavior beyond "answer the ask." RENT: Restate is named, open source, with
a real BYOC/managed offering — the only cluster where a talk names an
actually rentable service Karant lacks; adopting it means a second
execution substrate beside Postgres, the same objection as cluster B's
Oracle SDK — LEARN-the-pattern, not adopt-the-product, unless a concrete
need for live mid-run cancellation appears. EXP: send a running V2 station a
second, contradictory instruction outside the `asks` path and record what
happens. Loses if `asks` already forces every mid-run input through one
safe path, making the gap theoretical rather than real.

---

## 4. Ranked shortlist — top 5 follow-ups by value-per-effort

Re-ranked honestly: two new, more concrete opportunities (Sanders' exact
mechanism; van Dongen's mid-run-signal gap) outrank two of v1's original five.

1. **Deterministic content-scan EXP (cluster A, new #1).** v1 could only
   gesture at Sanders' talk from chapter titles; the transcript hands over
   an exact, cheap mechanism to test against `mcp/index.mjs`.
2. **Chunk-size EXP (cluster D).** Unchanged from v1's #1 — cheapest to
   scope, reuses `gate-checks`' live database, now backed by AI21's 20–40% number.
3. **Reproduce the mid-run-signal gap on a live V2 run (cluster G, new).**
   One deliberate test run, not a build — confirms `asks` already closes the
   gap, or surfaces a real one before it bites in production.
4. **Two-attacker loophole/overreach pilot (cluster F).** Reuses the EXP
   format and `gate.ts`; sharper than v1's single-attacker framing now that
   two distinct failure directions are meant to be found by separate agents.
5. **Fixed-budget grading pass (cluster C).** Same shape as v1's #4, now
   backed by Anthropic's 76%-vs-89%-at-equal-budget number, not a
   described-only claim.

**Demoted from v1's top 5:** mapping Karant's tables against Malcolm's
five-memory-type taxonomy, and auditing `RUNNER.md` against Chambers'
two-agent-category split — still worth doing, still cheap reading passes,
but two concrete falsifiable gaps now outrank two open-ended audits.

**Where v2 changed a v1 verdict:** (1) **Cluster B/G split** — v1 grouped
Malcolm and van Dongen under one "Substrate/memory" cluster from
descriptions alone; the transcripts argue different things (one store beats
several vs. make a function resumable via a journal), and conflating them
would have buried the mid-run-signal gap. (2) **Eve's availability** — v1
said "not stated to be public"; the transcript confirms `eve.dev` is public
and self-hostable. (3) **Ranking reshuffle** — Sanders' EXP moved from a
speculative guess to top-ranked, van Dongen's gap entered at #3, and the
memory-taxonomy/RUNNER.md audits dropped out of the top 5 — not because they
became wrong, but because two sharper candidates now outrank them.

---

## Addendum — Ex-Uber dev multi-agent workflow (utb7zYbK10c), transcript depth, 2026-09-17

Speaker is Flo (Lindy), interviewed by David Ondrej. Transcript never says
"ex-Uber"; only identity signal is "Lindy," his product.

**1. His style (concrete mechanics):**
- Claude Code, "basically vanilla": *"my cloud MD file is now basically
  empty... otherwise it's basically vanilla clut code."* Adds MCPs only.
- One shared context folder, not per-project: *"one massive agent folder...
  for all of my agent projects and context."*
- Refuses elaborate orchestration: *"confused to see everyone with those
  super complex setups."*
- Daily driver for most tasks is Lindy (cloud, multiplayer), not Claude
  Code: *"the bulk of my agent usage... it's Lindy"* — ~3,000 integrations,
  standing "routines," plus an iMessage number he texts all day.
- Team memory is auto-built ("automatic hydration") from Slack + meetings,
  not a hand-maintained wiki: *"the moment you write a wiki it's out of
  date."*
- Review stance: deliberately embraces duplication/chaos, expects patterns
  to converge later — each engineer built their own PR-review agent, *"it's
  a total mess and I love it... out of that chaos patterns are going to
  emerge."*
- Named failure mode, reported approvingly not as a bug: an agent skipped
  the company's declared ElevenLabs integration, wrote its own Python
  script, and stored its own API key instead.
- Protects unstructured build time: no-meeting Wednesdays, weekends with AI.

**2. Numbers/specifics (verbatim, sourced to him):**
- Model: *"under the hood, it's opus."*
- *"the base context... that's 100,000 tokens"* — HIS CLAIM, no methodology.
- *"ingested something like 20,000 messages"* (Slack) — HIS CLAIM.
- *"we have like 3,000 integrations"* — HIS CLAIM.
- Named participants: GPT-5.6 Pro, "Fable 5" (Lindy's own agent name —
  not Anthropic's Fable model; do not conflate).
- CEO-signup outreach *"within like 20 minutes"* — single anecdote, no baseline.
- *"at least 20 hours a week directly hands-on keyboard"* — stated as
  advice, not a measurement. HIS CLAIM.
- No cost figures for his own workflow; the $30/API pricing mid-episode is
  sponsor ad copy for a different product, excluded here.

**3. Compare against our practice:**

| His practice | Verdict | Why |
|---|---|---|
| Near-empty CLAUDE.md, vanilla harness | REJECT | Our CLAUDE.md is the routes table + lessons; emptying it trades traceability for convenience. |
| One shared "agent folder" | ALREADY DO | Postgres record + `docs/record/` is the stronger, queryable equivalent. |
| Auto-summarized team memory, no per-claim source | WORTH STEALING (mechanism only) | Steal ingest→note; reject no-citation summarizing — that's "cast is a promise, not a check." |
| Chaos-first duplicate agents, converge later | REJECT | Contradicts one-door (ADR-0006): one entry per task-class on purpose. |
| Agent invents own integration + stores own secret | REJECT | Violates the agent-cage; exactly what 0039/0041 exist to prevent. |
| Always-on personal texting surface | ALREADY DO | Our Telegram seat, but card-based HITL confirm, not open texting. |
| "Intelligence overrated, context wins" | WORTH STEALING (as prior) | Matches our bias, but his anecdote is unfalsifiable as told — needs our EXP N/C/M format first. |
| 20hr/wk prescription, chaos culture push | REJECT | HIS CLAIM, no evidence, not a testable technical practice. |
| "Agent builds its own integration when one's missing" | WORTH STEALING (bounded) | Fine for read-only capability probing; never for credential-writing, per the rejection above. |

**4. Top 3 steal-worthy, ranked by value/effort:**
1. **Cited session digests into the append-only record** — cheapest,
   highest leverage. Extend whatever writes `docs/record/` to append one
   daily digest row, each claim carrying its source row id (the discipline
   his "hydration" lacks). EXP-candidate: does a week of digests change
   `npm run toc` claim-rate vs. a week without.
2. **Named, bounded read-only "scout" routines.** His recruiting/signup
   scouts are just scheduled read-only subagents — a shape we already have.
   Formalize 1–2, e.g. a weekly scan for stale unclaimed `toc` items. No
   EXP needed — process, not a claim.
3. **Write down what happens when a declared tool is missing.** His org's
   answer (agent invents its own integration) is the failure we must not
   allow; name the refusal behavior in `src/lib/agent/session.ts` or the
   MCP tool docs. No EXP — a doctrine gap to close, not a claim to measure.

---

## Addendum 2 — evals/prompts (xyL2Ltkh-SA) + usage-limit automations (FqnNL8fnUWo), transcript depth, 2026-09-17

### Video A — How Evals and Prompts Shape Agent Behavior (Preetika Bhateja & Daniel Bump, YouTube Ads)

- **Foundation before eval.** Optimize the tool set first ("a focused and
  strong set of LLM friendly tools") and add an independent critique
  agent + remediation loop; only then build the larger agent eval.
- **"Vibing" is a deliberate early stage**, not a shortcut skipped later:
  intuition-based, non-scalable inspection of outputs finds failure
  patterns fast and lets radical prompt/architecture changes happen
  before an eval exists to fight you. Jumping to scaled raters too early
  "can cause you to have very big ups and downs" while the eval itself is
  still being calibrated. CLAIM/no methodology given for the ups-and-downs chart.
- **Start small, test negatives.** A few core tasks first; checking the
  model *didn't* do something bad is "just as critical" as checking it did the task.
- **Human raters: rubric + examples, then explanations.** "Providing them
  with a clear rubric... with very clear examples" came first; **human-human
  agreement within the team** on what counts as pass/fail had to be strong
  *before* raters were trusted. Getting an **explanation**, not just
  pass/fail, from every rating was named separately as high-value —
  multi-output/multi-turn cases especially don't reduce to pass/fail.
- **LLM-judge calibration is ongoing, not one-shot.** They "monitored
  disagreements" (or agreements) between human and LLM raters over time via
  a sampling pipeline, and went "a little bit beyond pass and fail" by
  reading agent traces and spot-checking the reasoning behind a verdict.
- **Named failure mode, found only via trace.** An agent told repeatedly
  "disclaimers can never be removed" still removed one; the categorical
  pass-rate never caught it. The trace showed the agent's own reasoning:
  *"I found a disclaimer and now I'm going to go ahead and remove it."*
- **Hill-climb on patterns, not isolated runs.** Fixating on one failing
  example is "kind of a trap" in a non-deterministic system — the golden
  set needs multiple examples per pattern, judged by failure rate on the
  pattern, and test sets should be refreshed with prod data.

**What this says about EXP-004's rubric failure.** EXP-004's own diagnosis
— my paraphrase of Anak's rule was stricter than his actual judgment — is
exactly the gap this talk's ordering is built to catch: rubric v1 skipped
"human-human agreement should be strong within your team" (here: agreement
between my transcription and Anak's own judgment) before any rater, human
or LLM, was trusted against it. Two concrete techniques transfer directly
to rubric v2: (1) capture an **explanation** alongside every label in
`docs/experiments/labels/`, not just pass/fail, so the labeled pair already
planned as few-shot carries *why* Anak passed it; (2) before closing
EXP-004, **read the two free models' actual reasoning trace** on the
mis-graded card — the same move that caught the disclaimer removal — to
find the exact clause of rubric v1's wording the models leaned on that
Anak's own judgment didn't.

### Video B — How to Build GPT-6 Astra Automations that don't eat your usage limit (Nate Herk)

- **Scheduled tasks inside Codex bill the weekly subscription limit**,
  even when the task is fully deterministic — the core problem statement.
- **Split each automation into deterministic vs non-deterministic steps**
  first; only the judgment steps (research decisions, drafting) need AI —
  "the more deterministic your automation gets, the more of a waste it
  would be to use codeex to host that."
- **Three tiers, ascending cost/complexity**: (1) scheduled automation — a
  script Codex writes once, hosted on trigger.dev, off the subscription
  entirely; (2) webhook-triggered automation — same principle, event-based,
  can be 100% AI-free with placeholders; (3) Codex SDK automation — the
  full agentic loop, kept **only** for genuinely unbounded-iteration work
  (unknown research depth), and paid for as API credits — "paying for
  Astra via API credits is obviously more expensive than paying for Astra
  via subscription," so this tier is deliberately last-resort.
- **Named failure of giving an agent free rein over a side effect**: a
  standing routine with full ClickUp access "started to just go rogue"
  after about a month, sending DMs to the wrong channel because "the agent
  was just interpreting the message different every time." Fix: hard-code
  the channel/message ID in the generated script instead of trusting agent
  discretion for a step that needs none.
- **Numbers, single-demo (CLAIM, no baseline)**: one test run of the
  morning-brief automation cost "about 1.33 cents"; an explicit per-run
  research budget was set at 25 cents before scaling.
- **Portability over native connections**: secrets kept in a local `.env`
  file rather than harness-native plugin connections, specifically so keys
  can be copy-pasted to a different host (Codex → trigger.dev) without
  redoing auth.
- **Test locally, deploy, test hosted, then enable schedule** — a fixed
  four-step gate before flipping any automation live.

**Mapped onto #171's levers:**

| Video B technique | vs #171 | Note |
|---|---|---|
| Split deterministic steps out of the agent loop entirely | **ADDS** | Stronger than "cheap-model delegation" — zero tokens beats a cheap-model call for steps needing no judgment. |
| Host recurring work off the metered chat surface (trigger.dev) | **ADDS** | A structural lever #171 doesn't have: leave the metered surface, don't just optimize inside it. |
| Hard-code side effects instead of agent discretion | **CONFIRMS** | Same instinct as hook-filtered bash output — constrain what varies. |
| Per-run cost ceiling before scaling | **CONFIRMS** | Matches `usage_ledger`/spend-cap discipline already in place. |
| Reserve full agentic loop for genuinely unbounded steps | **ADDS**, generalizes | Extends cheap-model delegation from "cheaper model" to "no model, no harness, at all." |

**Harness-drives-cost claim (TrueForge/TrueFoundry):** Video B **supports**
it, and hands over a sharper mechanism than "fewer tokens per run" — the
*same* model (Astra) run as a standing Codex routine bills the weekly quota
every trigger; the identical task, authored once by Codex and executed by
trigger.dev, costs ~1.33 cents and zero ongoing quota. That is which
surface bills at all, not harness efficiency, driving the cost gap. Still a
single uncontrolled demo, not a benchmark — mark CLAIM/mechanism-shown-once.

### Verdicts table

| Practice | Verdict | Reason |
|---|---|---|
| Rubric + examples before trusting any rater (human or LLM) | WORTH STEALING | Directly names EXP-004's gap; feeds rubric v2. |
| Capture rater explanations, not just pass/fail | WORTH STEALING | Matches the planned few-shot pair; makes the label corpus richer without a second source of truth. |
| Ongoing LLM-judge-vs-human disagreement sampling | WORTH STEALING | Interim signal before the ~30-label DSPy/TextGrad threshold is reached. |
| Read the failing trace before re-writing the rubric | WORTH STEALING | Cheapest possible EXP-004 step; no new tooling, applies today. |
| "Vibing"/intuition-first before any eval exists | DELIBERATELY REJECT | Contradicts pre-registered N/C/M — EXP-004 already shows what trusting an un-pre-registered rubric costs. |
| Deterministic steps run with zero model/harness involvement | WORTH STEALING | Directly answers #171 and the exhausted-quota problem; no second source of truth, purely subtractive. |
| Leave the metered chat surface for recurring deterministic work | WORTH STEALING | Same reasoning; a real Codex-hedge candidate beyond just adding a second harness. |
| Hard-code side effects instead of agent discretion | ALREADY DO | Matches the agent-cage philosophy (one-door, least-privilege) already in force. |
| Per-run spend ceiling before scaling an automation | ALREADY DO | `usage_ledger` + `idempotency_key` + spend-cap tests already do this. |
| Local `.env` copied host-to-host over scoped, revocable connections | DELIBERATELY REJECT | Contradicts 0039/0041/0054 — per-connection, revocable, expiring credentials beat a portable static key. |

### Top 3 steals, ranked by value-per-effort

1. **Explanation field + trace inspection for rubric v2.** Add an
   `explanation` field beside each label in `docs/experiments/labels/`, and
   before closing EXP-004, read the two free models' reasoning trace on the
   human-approved card they mis-graded. EXP-candidate: a rubric-v2 draft
   built from Anak's own words plus explanations is re-run against the same
   held-out card set; falsified if disagreement persists (points back to
   model quality, not rubric fidelity, reopening the original suspect).
2. **Disagreement-rate sampling as an interim signal**, before the ~30-label
   DSPy/TextGrad threshold. Track model-judge-vs-Anak agreement per new
   label as it lands, rather than waiting for the full corpus. No EXP
   needed — a logging step added to the existing labelling flow.
3. **Audit new/changed automation surfaces for deterministic steps that
   don't need a model at all** — starting with `scripts/notify-checks.mts`
   and `src/lib/notify/`, both new in this session's working tree. EXP-
   candidate: run one automation's deterministic half as plain code vs. as
   an agent step for a week, measure quota/token delta for identical
   output; falsified if the "deterministic" half turns out to need judgment
   often enough that a script can't match it.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
