# Scouting report — AI Engineer conference talks, nine videos Anak flagged

Dated 2026-09-16. Sourced from YouTube video pages fetched via `r.jina.ai`
proxy (`https://r.jina.ai/https://www.youtube.com/watch?v=<id>`); direct
YouTube fetches and two transcript-service attempts
(`youtubetotranscript.com`, `notegpt.io`) were tried first and refused (403 /
404 / 401-gated page). **No transcript was retrievable for any of the nine
videos** — every entry below is **description-only depth**: title, speaker,
channel, view count, upload date, and the YouTube description text (which for
this channel runs to several paragraphs plus a chapter list, not a one-liner).
Where the description itself quotes the speaker, that quote is marked as
UNVERIFIED against the actual talk audio — it is what YouTube's own
description text attributes to the speaker, not something this report heard.
All nine were uploaded/premiered **2026-09-14** to the **AI Engineer**
channel (639K subscribers at fetch time).

No content below goes beyond what was fetched. Where a bullet is inference
from Karant's own architecture rather than something the source said, it is
labeled **(our read)**.

---

## 1. Per-video notes

### r9OwPx_HoV0 — Stop Chunking Like It's 2022 (Yuval Belfer, AI21 Labs)
**Depth: description-only.** 3,493 views.
- Core claim (UNVERIFIED, from description): "there is no correct chunk size,
  because the correct size is a property of the query" — but indexing happens
  before any query exists.
- Cited demo: Seinfeld-transcript experiments — a 100-token chunk perfectly
  ranks one query, fails completely on another where the answer spans scenes.
- Reported result: duplicating a dataset at six chunk-window sizes and running
  oracle retrieval showed a 20–40% recall gap between the best per-query size
  and any single fixed size.
- Proposed fix: index the corpus at multiple chunk sizes simultaneously,
  query all of them, merge with reciprocal rank fusion, and return whole
  documents so rankings are comparable across sizes. Tradeoff stated as 2–5x
  memory overhead for "minimal" latency increase.
- Relevance: Karant chunks Thai documents on characters (CLAUDE.md §"Thai
  will fail silently") at one size per corpus. This is a direct challenge to
  a single-chunk-size ingest pipeline — relevant to `src/lib/ingest/` and
  `supabase/migrations/0002_search.sql`'s `search_chunks`.

### 9dYcwOkpCE8 — How We Solved Agent Building (Andrew Qu, Vercel)
**Depth: description-only.** 83,806 views. Qu is "Chief of Software" at
Vercel per the fetched page.
- Iteration path described: v1 single mega-prompt with DB schema in context →
  v2 chain of specialized planning/execution agents → v3 one agent managing
  its own state, in a sandboxed environment with a semantic layer, which
  reportedly doubled the evaluation score versus v2.
- Cited inspiration: Claude Code's effectiveness came from file-system
  operations rather than chained tool calls.
- Team distilled recurring queries into ~100 reusable "skills" and built
  "Eve," described as bringing Next.js-style file-system conventions to
  agents, with ~20 specialized agents deployed internally.
- Relevance: the "one stateful agent over a sandboxed filesystem, skills as
  files" pattern parallels Karant's `runs`/station model and the
  `wants_claude_md` per-run CLAUDE.md choice (0057) — both put durable
  instruction in files an agent reads, not in a prompt chain.

### fjF8EKnxKCU — Agents Without Code: Skills, YAML, and Filesystems Replaced Python (Philipp Schmid, Google DeepMind)
**Depth: description-only.** 29,179 views.
- Demo structure: the same GitHub-PR-review agent built three ways — hand-
  written Python loop, framework-generated tools, hosted sandbox with
  injected credentials — ending at "only an AGENTS.md file and a bash
  script."
- Quoted line (UNVERIFIED): "If your harness gets more complex as models
  improve, you are probably overengineering it."
- Stated design principle: push complexity server-side; keep instructions,
  rules, and evals local.
- Relevance: directly parallels Karant's `local-build.ts` note that both
  factories build in Karant's own process, and the `runs.wants_claude_md`
  mechanism — a live test of "does a plain file replace code."

### jA_x7F8caHI — No Memory, No Harness: Why the Database Is the Last Line of Defense (Kay Malcolm, Oracle)
**Depth: description-only.** 7,431 views.
- Framing quote (UNVERIFIED): "Git records what changed, not why anyone
  decided it" — used to motivate a memory layer alongside version control.
- Five-way memory taxonomy given: short-term (in-session), long-term
  (cross-session), episodic (past events), procedural (steps taken),
  semantic (meaning).
- Anecdote: a prior role where each new specialized database added two
  standing meetings — framed as the cost of database proliferation.
- Live-demo bit: four audience volunteers each representing a different
  database type, trying to reconcile one sentence between them — illustrating
  agents burning tokens reconciling conflicting stores.
- Relevance: this is the closest talk to Karant's own substrate thesis — one
  append-only shared Postgres record rather than several specialized stores.
  Karant's `runs`, `asks`, and `usage_ledger` already collapse several of
  Malcolm's five memory types (procedural = run rows, episodic = the audit
  log, semantic = the corpus + embeddings) into one Postgres schema under
  RLS, which is the "database as last line of defense" she is arguing for.

### 4lXks428C9o — We let an AI agent execute Bash and lived to talk about it (Sarah Sanders, PostHog)
**Depth: description-only.** 6,467 views. Sanders is "Context Engineer" at
PostHog per the fetched page.
- Scenario discussed: a malicious PR injecting a prompt-injection payload
  into an open-source content pipeline, with blast radius across "thousands
  of developer machines."
- Product named: PostHog's "Wizard," an agentic CLI that installs SDKs and
  builds dashboards, cited as used by ~8,000 people weekly.
- Chapter list (titles only, not elaborated in the description): "malware
  starter pack," "prompts as insufficient security," "allow list
  effectiveness," "attack composition vs. code review," "context supply
  chain," "detection mechanisms," "sub-agent secret-hunting behavior," "rule
  anatomy."
- Relevance: bears on the Telegram operator seat and the MCP server's
  read-only tool surface (`mcp/index.mjs` — no tool may open a gate). The
  chapter titles alone suggest a specific claim — "prompts are insufficient
  security, allow-lists work better" — that we could not verify beyond the
  title; flagged as an EXP candidate below rather than a lesson taken as
  read.

### cI7zfqusmFU — Every step you take, every call you make: the reliable agent stack (Giselle van Dongen, Restate)
**Depth: description-only.** 6,259 views.
- Quoted scenario (UNVERIFIED): "a research agent asks a human to approve its
  plan, then waits" — potentially a month, "spanning restarts and
  redeploys," while consuming "no serverless execution time."
- Stated four ingredients of "durable execution": retry logic, recovery
  logic, session isolation, and the ability to stop something already in
  flight.
- Chapter list includes: journal-based failure recovery, a Slack-based
  research-agent demo, "virtual objects as stateful actors," agent-loop
  signaling, call-stack cancellation/rewinding, distributed logging.
- Relevance: the "wait a month for a human, at zero execution cost" pattern
  is exactly the shape of Karant's `asks` table (0056, a stalled loop raises
  its own ask) and `attentionOf` (`src/lib/workflow/attention.ts`) — Karant
  already does this by storing state in Postgres rather than keeping a
  process alive, which is one instance of "durable execution" achieved
  without their infrastructure layer.

### hOWU0KPUp1k — Loophole: Adversarial Agents To Stress Test Your Morality (Brendan Rappazzo, Morgan Stanley)
**Depth: description-only.** 4,182 views. Described as Rappazzo's own
open-source project, independent of his employer per the description.
- Origin story cited: a personal question about DNA-consent in forensic
  applications.
- Architecture described: one agent drafts a moral code into formal rules,
  a second ("loophole hunter") finds scenarios that are immoral but legal,
  a third finds scenarios that are moral but illegal ("overreach"), and a
  judge agent escalates genuine contradictions back to a human for
  refinement.
- Quoted line (UNVERIFIED): "An insurance company does not train its risk
  model on your DNA. It trains on artifacts derived from your DNA."
- Cited applications: constitutional system prompts for chatbots, contract
  verification against terms of service, and a simulated US Senate that
  amended Medicare legislation to reach 52 votes.
- Relevance: this is an adversarial multi-agent pattern for finding gaps
  between a stated rule and its consequences — structurally close to
  Karant's own EXP format (a testable claim with controls) and to the
  cadence watchers / CI behavior evals, which already play a similar
  "try to break the stated rule" role against Karant's own gates.

### gxVZ_1tuuq4 — Harness Engineering: Building the Production Cage for Powerful Domain Agents (Mike Chambers, AWS)
**Depth: description-only.** 14,911 views. Chambers: "Senior AI Specialist
Developer Advocate," AWS.
- Definition given (UNVERIFIED, but stated plainly as the talk's framing):
  "Take an agent, remove the model, and everything left over is the
  harness."
- Two-category split: agents people interact with (need memory, skills,
  tools, MCP servers) vs. agents an organization builds and runs (need loop
  management, scaling, payments, identity, runtime, context management,
  observability).
- Coined term (UNVERIFIED): "slop ops" — agents spinning up cloud resources
  directly instead of going through owned infrastructure-as-code.
- Demo arc per chapters: bare SDK agent with a calculator tool → session
  manager + conversation history → deployed architecture with memory as
  separate managed infrastructure.
- Relevance: "harness = agent minus model" is close to how CLAUDE.md
  describes the agent cage (RLS as the boundary, not the UI) — Karant
  already treats infrastructure-as-code and Postgres policy as the
  non-negotiable layer beneath any agent. "Slop ops" names exactly the
  failure mode `src/lib/agent/session.ts` and the service-role-key ban
  exist to prevent.

### PXj0p_mW9nI — Tokens Should Have Jobs (Katelyn Lesse & Angela Jiang, Anthropic)
**Depth: description-only.** 4,306 views. Lesse: Platform Engineering Lead,
Anthropic; Jiang: Platform Product Lead, Anthropic.
- Core claim (UNVERIFIED): tokens are not fungible — "same tokens, different
  jobs, better answer."
- Cited benchmark: an executor-only agent scored 76 on a financial-analysis
  task; reassigning some of the same token budget to a consulting "advisor"
  role raised the score to 89 (holding total budget constant, per chapter
  "Holding the budget constant").
- Three named token-job strategies: **advising** (agent consults another
  mid-task), **grading** (a rubric-based grader scores attempts, sends the
  executor back to iterate), **dreaming** (agent reads its own past
  transcripts and writes findings to memory for future runs).
- Quoted line (UNVERIFIED): "A profit and loss statement that is 80 percent
  accurate is not 80 percent useful, it is useless, because you cannot make
  up a cost number."
- Relevance: "dreaming" (transcript → memory write for future runs) is
  structurally close to what an EXP file plus the shared Postgres record is
  for — turning a run's transcript into a durable, queryable fact rather
  than discarding it. "Grading" as a distinct token-job maps onto the
  cadence watchers / CI behavior evals acting as a rubric-scorer separate
  from the executing agent.

---

## 2. Classification — lesson clusters

**A. Harness/cage discipline** — *the harness is defined by what remains
when you subtract the model, and a system is only as safe as the boundary
around the agent, not the prompt inside it.*
Talks: gxVZ_1tuuq4 (Chambers), fjF8EKnxKCU (Schmid), 4lXks428C9o (Sanders).

**B. Substrate/memory** — *one durable, queryable record beats several
specialized stores, because reconciling stores costs more than the
specialization saves.*
Talks: jA_x7F8caHI (Malcolm), cI7zfqusmFU (van Dongen).

**C. Token economy** — *not all tokens do the same job; spending some of the
budget on advising, grading, or reflecting on past transcripts can beat
spending all of it on execution.*
Talks: PXj0p_mW9nI (Lesse & Jiang).

**D. Ingest/chunking** — *a fixed chunk size is a property of the corpus
chosen before the query exists, and no single size is correct for every
query.*
Talks: r9OwPx_HoV0 (Belfer).

**E. Agent-authoring without code** — *the fastest-moving part of an agent
system should be a file (YAML, Markdown, AGENTS.md) a person edits, not a
code path a person redeploys.*
Talks: fjF8EKnxKCU (Schmid), 9dYcwOkpCE8 (Qu).

**F. Adversarial testing** — *a second agent whose job is to find the gap
between a stated rule and its consequences surfaces failures a single
compliant agent never will.*
Talks: hOWU0KPUp1k (Rappazzo).

(fjF8EKnxKCU sits in both A and E — it is a harness talk whose concrete
demonstration is "the harness collapsed to a file.")

---

## 3. Per-cluster: leverage / learn / rent / EXP-candidate

### A. Harness/cage discipline
- **LEVERAGE NOW:** `src/lib/agent/session.ts` (the only way the agent
  reaches Postgres) and the RLS-first non-negotiable already implement
  Chambers' "harness = agent minus model" — the boundary is in the database,
  not the prompt. `mcp/index.mjs`'s read-only tool surface is the same
  answer to Sanders' "prompts are not security" framing, already built
  before this talk was watched.
- **LEARN:** Chambers' explicit split between "agents people use" (memory,
  skills, tools) and "agents an org runs" (loop management, scaling,
  payments, identity, observability) is a checklist Karant's `factory-v2`
  and `runners` design (`RUNNER.md`) haven't stated this cleanly — worth
  auditing `docs/spec/RUNNER.md` against it.
- **RENT:** none named in fetched material that fits a capability trial —
  PostHog's "Wizard" is a competitor/adjacent product, not a rentable
  service for us.
- **EXP-CANDIDATE:** "An MCP allow-list stops a prompt-injected agent from
  reaching a destructive tool more reliably than a system-prompt rule does."
  Phrased to lose: run the same injected-PR scenario against (a) a
  prompt-only guard and (b) `mcp/index.mjs`'s current read-only tool
  allowlist, and see whether (a) is actually bypassed while (b) holds —
  this could fail if the allowlist is also bypassable via a legitimate tool
  misused.

### B. Substrate/memory
- **LEVERAGE NOW:** Karant already has the "one record, not five stores"
  answer Malcolm is arguing toward — `runs`, `asks`, `usage_ledger` in one
  RLS-governed Postgres schema (0001, 0010). The append-only shared record
  this repo already treats as substrate is the thing her talk is a case
  for, not a gap to fill.
- **LEARN:** her five-way memory taxonomy (short-term / long-term / episodic
  / procedural / semantic) is a useful audit grid — worth mapping each of
  Karant's tables against it explicitly once, to check nothing is silently
  missing a type (e.g., is there a genuine "semantic" memory distinct from
  the corpus embeddings?).
- **RENT:** none named.
- **EXP-CANDIDATE:** "Reconciling Karant's shared Postgres record costs
  fewer tokens per run than a hypothetical multi-store split would" — hard
  to test directly without building the alternative; more realistically,
  phrase as: "A run that queries `runs`+`asks`+`usage_ledger` via one Ctx
  door resolves an attention check in fewer round trips than a version that
  queried three separate services would need" — a claim about round-trip
  count, measurable from `src/lib/workflow/attention.ts` call sites.

### C. Token economy
- **LEVERAGE NOW:** nothing yet built that assigns tokens distinct "jobs" —
  this is a genuine gap. Cadence watchers and CI behavior evals are closest
  to Lesse/Jiang's "grading" role (a separate scorer, not the executor).
- **LEARN:** the "advising / grading / dreaming" vocabulary is worth
  adopting to name what Karant's evals already partly do (grading) and what
  it does not yet do (advising mid-run, dreaming from past transcripts into
  memory).
- **RENT:** none named — this was a methodology talk, not a product pitch.
- **EXP-CANDIDATE:** "Giving a fixed token budget a 'grading' pass (rubric
  scorer + one iteration) produces a measurably better output than spending
  the same budget entirely on a single executor pass, on a Karant answer-
  generation task." Phrased to lose: could show no improvement, or worse,
  if the grading pass itself burns budget the executor needed.

### D. Ingest/chunking
- **LEVERAGE NOW:** `src/lib/ingest/` and `supabase/migrations/0002_search.sql`
  (`check_coverage`, `search_chunks`, `find_precedent`) currently chunk Thai
  text on characters at one size (CLAUDE.md's Thai-rules section). This is
  the exact single-fixed-size setup Belfer's talk argues against.
- **LEARN:** "chunk size is a property of the query, not the corpus" is a
  genuine principle worth internalizing before the next ingest change,
  independent of whether we adopt his specific multi-index solution.
- **RENT:** none named — his fix (multi-size index + reciprocal rank fusion)
  is a technique, not a service.
- **EXP-CANDIDATE:** "Indexing a sample of the Thai corpus at two chunk
  sizes and merging with reciprocal rank fusion improves recall on a fixed
  eval set of clause-lookup queries versus the current single-size chunking
  — measured against `gate-checks`' live corpus, at some memory-overhead
  cost." Phrased to lose: recall may not move, given Thai-specific
  segmentation already dominates chunk quality more than size does.

### E. Agent-authoring without code
- **LEVERAGE NOW:** `0057_wants_claude_md` (per-run CLAUDE.md choice) and
  `src/lib/factory/v2-bundle.ts` (V2's Execute prompt — "the stack is the
  request") are already instances of "the file is the interface, not the
  code." Worth naming this explicitly as the same pattern Schmid and Qu
  describe, rather than treating it as Karant-specific.
- **LEARN:** Schmid's stated test — "if your harness gets more complex as
  models improve, you're overengineering it" — is a usable tripwire for
  reviewing `src/lib/factory/engine.ts` and `v2-requirements.ts` over time.
- **RENT:** Vercel's "Eve" (Next.js-style file conventions for agents) is
  named as a Vercel-internal framework in the description, not stated to be
  public/rentable — cannot recommend a capability trial on unverified
  availability.
- **EXP-CANDIDATE:** "A run configured via `wants_claude_md` alone (no code
  change) produces output as compliant with a brief as a run requiring a
  prompt/code change to the same effect" — testable by comparing two runs
  on the same request, one steered purely through CLAUDE.md content, one
  through a code-level prompt tweak.

### F. Adversarial testing
- **LEVERAGE NOW:** Karant's EXP format (a testable claim with controls,
  phrased so it can lose) and the cadence watchers / CI behavior evals
  already play the "find where the stated rule and its consequence diverge"
  role Rappazzo's loophole-hunter agent plays, just without a dedicated
  adversarial agent role.
- **LEARN:** the three-role split (rule-drafter / loophole-hunter /
  overreach-finder / judge-escalator) is a reusable pattern for stress-
  testing any Karant policy stated in prose (e.g., the cost-gate policy in
  `gate.ts`, or the "one door" rule) — worth trying on one policy as a
  pilot before generalizing.
- **RENT:** none named — described as Rappazzo's independent open-source
  project; name/repo not given in the fetched description, so nothing
  concrete to trial yet.
- **EXP-CANDIDATE:** "Running a loophole-hunter-style adversarial pass
  against the coverage-gate policy (`GATE_POLICY` in `gate.ts`) surfaces at
  least one legal-but-unintended query pattern that the existing
  `gate-checks` suite does not catch." Phrased to lose: the existing 55+
  static checks may already cover the space the adversarial pass would
  find, in which case the EXP fails to add anything.

---

## 4. Ranked shortlist — top 5 follow-ups by value-per-effort

1. **Name the "chunk size is a query property" principle in an EXP file
   against the live Thai corpus (cluster D).** Cheapest to scope — Karant
   already has `gate-checks`' live target database and a fixed eval set to
   reuse; a two-size pilot index is a small ingest-side experiment, not a
   rebuild, and it directly tests a claim that could genuinely move
   citation recall.

2. **Try the loophole-hunter pattern on one existing policy (cluster F).**
   Reuses Karant's own EXP format and existing gate/policy code
   (`gate.ts`), needs no new infrastructure, and either finds a real gap in
   `gate-checks` or gives confidence the static checks already cover the
   adversarial space — useful either way.

3. **Map Karant's `runs`/`asks`/`usage_ledger` against Malcolm's five-type
   memory taxonomy (cluster B).** Pure documentation/audit work, near-zero
   build cost, and either confirms the substrate is complete or surfaces a
   genuinely missing memory type before it becomes a production gap.

4. **Pilot a "grading" pass on one answer-generation task (cluster C).**
   Moderate effort — needs a rubric and a second scorer call — but tests a
   concrete, falsifiable claim about token allocation that could inform
   `src/lib/answer/answer.ts`'s validate stage if it wins, and costs little
   if it loses.

5. **Audit `RUNNER.md` against Chambers' two-agent-category split (cluster
   A).** Lowest execution cost (a reading/writing pass, no code), and
   RUNNER.md is explicitly marked "DESIGN, NOT BUILT" — the cheapest moment
   to catch a missing category is before anything is built against it.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
