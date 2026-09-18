# Scouting backlog A — 2026-09-17

Six transcripts, against ~85 already-scouted talks in the eleven files at
`docs/record/scouting-*.md`. Grepped headings/Top-N sections first (never
full-read); no video ID or title from this batch appeared in that corpus —
genuinely new material, not rehash. Full transcripts read below.

## 1. jtzh-GBXBWc — "The Factory That Dreams" (Rushabh Doshi) — the comparison

Marketing talk (Machinecraft's "Eira"), thinner on engineering than the
title promises — no coordination mechanism, no DSL, no failure numbers are
named. What IS concrete:

- **36 agents**, not 39 (title mismatch, worth noting if this gets cited).
  Role specialists (Athena/Prometheus/Plutus/Hephaestus/Vera/Memnon), "hold
  meetings," resolve to one answer — no framework named, no routing logic
  disclosed.
- **One universal human gate**: "Eira drafts, human sends" — nothing else
  is gated. Contrast with Karant: eleven *declared* stations, each a stop
  a person can hold (FACTORY.md §17+), not one send-checkpoint at the end.
  This is a real architectural difference, not an oversight on either
  side — Eira optimizes for GTM throughput; Karant optimizes for a
  government-document evidence trail where every intermediate step needs
  its own accountable stop.
- **Memory**: working / pinned facts / episodes / relationship-warmth /
  salience gate, plus a nightly **"dream cycle"** — replays the day,
  consolidates, resolves contradictions (corrections win), forgets stale
  junk, writes a report. This is the one genuinely reusable idea: a
  *scheduled* consolidation pass over accumulated history. Karant's
  append-only record + derived projections already has the right shape
  (projections never a second source of truth) but has no scheduled
  consolidation job — that's a real gap, not a re-hash of anything on
  record.
- **No coordination/framework disclosed** — "one cursor tab," "213 tools
  over one protocol" (presumably MCP), no orchestration engine named.
  Cannot evaluate against our DSL/v2-model claim of "compiles to a station
  model" because nothing here says how routing actually happens.
- Cost narrative ($30k build vs $230k quoted, ~$2-3k/mo run) is a founder
  claim, unverifiable, no methodology given.
- Open-sourced as "Brain OS" (forkmybrain.org) — unverified, not evaluated.

**Verdict: RENT — watch, don't adopt.** Too thin on mechanism to steal
anything but the *shape* of nightly consolidation. Our per-station gate
discipline is a **DELIBERATE REJECT** of the single-gate pattern, for a
stated reason (evidence trail per station, not just at send-time).

## 2. 9weiIHy9T_0 — IndyDevDan, agentic benchmark picks

**New, not previously scouted.** Picks 5 benchmarks (Terminal Bench, Apex
Agents, Automation Bench, Artificial-Analysis Omniscience, DeepSWE) over
the compressed AA index, on a performance/cost/speed "trade-off triangle."

- **Method is not reproducible evidence for us**: he reads third-party
  dashboards and narrates them; no first-party runs, no raw data, no
  methodology disclosed beyond "look for variance, distrust flat lines."
  Every specific number (e.g. "Astra uses 2.7x fewer tokens than Fable 5")
  is a **CLAIM by citation of a public leaderboard**, not something he ran
  himself — mark unevidenced.
- **Genuinely useful, not previously recorded**: Automation Bench
  penalizes **guardrail violations separately from task completion** —
  "did you break something on your way to done" as its own axis. And
  Artificial-Analysis Omniscience gives **zero score penalty for "I don't
  know"** and only penalizes stated-wrong answers — a benchmark built
  around exactly the discipline our answer contract already enforces
  (Answered/Silent/Absent; never guess). This is a strong **CONFIRMING**
  external data point for that doctrine, not new for us structurally, but
  worth citing as third-party validation that refusal-without-penalty is
  a recognized good property, not an idiosyncrasy.

**Verdict on his method: DELIBERATELY REJECT as an evidence source** for
our substitution law — public dashboards are CLAIM-tier, never certificate-
tier. His actual picks (variance-over-index, refusal-friendly benchmarks) —
**WORTH STEALING as selection heuristics**, not as scores.

## 3. FBVNS1l5Vb8 — "How Anthropic ACTUALLY Prompts Fable 5.1" (Nate Herk)

**New — a different Nate Herk video than the one already on record**
(`scouting-aie-talks` Video B covers his GPT-6 Astra Automations talk;
this one is unrelated). German-language, but genuinely **sourced**: he
quotes directly from Anthropic's own Claude-platform prompting
documentation for Fable 5.1, not inference.

Four sourced practices: (1) state the finished-result/goal, not a task
list — let the model derive steps; (2) tune effort per task against your
**own evals**, not defaulted to High/Max — and Fable 5.1 can change effort
**mid-conversation per-message without losing prompt cache** (other models
need a new session per level change); low effort calls
search/retrieval tools less and answers from memory more; (3) **make
self-verification explicit in long prompts** — quoted verbatim from the
docs: "verify every claim against tool-call results from the session
before reporting progress; report only work you have evidence for; if
something hasn't been verified, say so explicitly"; (4) parallelize and
delegate — decompose into independent sub-tasks, orchestrator coordinates
rather than does the work itself.

- **Strongly CONFIRMING**: practice (3) is Anthropic's own official
  prompting guidance for the model we run, and it is close to
  word-for-word our own "reviewed is not runs" / never-claim-completion
  doctrine (CLAUDE.md). This is independent, vendor-sourced validation
  that the discipline is not house eccentricity.
- **New, actionable**: (2)'s effort-level tuning "against your own evals"
  is a smaller, cheaper axis than engine substitution (EXP-006/EXP-007) —
  same engine, different cost tier, and Fable 5.1's per-message effort
  switch (no cache loss) makes it cheap to trial. Not currently exercised
  anywhere in `docs/experiments/`.

## 4. Rlk0GLRWwTI — mislabeled; yields nothing on the registered question

Title says "The Future of AI Is a Graph." The actual transcript is a
different, older Karpathy talk — Stanford hackathon keynote covering
Software 1.0/2.0/3.0 (instructions → learned weights → prompts) and a deep
dive into the transformer/attention mechanism, described as
"data-dependent message passing on a directed graph" — i.e. **attention
internals**, not a code-context-graph or knowledge-substrate thesis. It
never touches retrieval architecture, repo-maps, event logs, or
projections. **Nothing here confirms or contradicts our event-log-plus-
projections thread or P-03 (aider repo-map vs Greptile)** — wrong talk for
the brief's question. Reporting the mismatch rather than manufacturing a
connection; if the intended Karpathy graph talk exists elsewhere it wasn't
in this batch.

## 5. hm8NzEd5io0 — "How founders build on Claude Managed Agents" (official)

Vendor roundtable (3 founders: meeting-brief assistant, cross-account sales
agent "Watchtower," self-healing product-analytics agent). Already-recorded
skeptical/technical counterpart: `docs/spec/RUNNER.md` §11 ("the
engineering is not the question; the disclosure is" — third-party
execution of client-derived code needs the client's yes, not Karant's) and
`docs/record/sandbox-recon-2026-0907.md` line 67 (concrete pricing: 1,550
free container-hrs/org/mo then $0.05/hr, **no network at all** managed,
real egress delegated to self-hosted E2B/Modal/Daytona, 30-day container
reuse).

- **Agreement**: both sources converge on cost-vs-control as the central
  axis, and both independently land on "buy while your differentiator is
  elsewhere, build when the harness becomes the differentiator."
- **Conspicuous omission**: no founder raises client-data disclosure as a
  concern for *their own* end customers, despite one of them literally
  sandboxing customers' source code — exactly the axis RUNNER.md names as
  the actual question. Vendor content stays silent on it throughout.
- **Genuinely new**: an "Outcomes" pattern — an independent verifier agent
  in a separate context window, grading against a rubric, that can choose
  to **show the user nothing** rather than an unverified answer. A real
  analogue to `src/lib/answer/cite.ts`'s "unresolvable citations are
  dropped, not rendered" — external confirmation the pattern is sound, not
  something to build (we already have it). Also new: founders report cost
  optimization as **"all or nothing"** below frontier-model tier — no
  granular levers — which sandbox-recon's pricing table doesn't capture;
  worth a `RENT — watch` flag, not urgent since Karant builds via its own
  `local-build.ts`, not Managed Agents.

## 6. eo0As3rieA8 — "Best AI agent harnesses" (0xSero)

**Preference-only, no comparative evidence** — confirms the brief's
expectation. A home-lab tour (Pi, OM built on Pi, Codex, Zcode, local GLM/
Kimmy/Quen on DGX Sparks/RTX 6000s/3090s), zero benchmarks, zero controlled
comparisons. Two things worth naming without overclaiming:

- **Advisor-as-supervisor pattern**: OM runs a separate model (Kimmy K3)
  reading the full transcript, intervening only occasionally, stopping the
  main agent if it loops or goes off-track — a lightweight, unscored
  analogue to Karant's gate-stops-rather-than-auto-advances discipline, but
  offered with zero measurement.
- **Anecdotally confirms** engine and harness are practically separable —
  he swaps Claude/GLM/Kimmy/Quen freely under the same harnesses (Pi/OM) —
  consistent with `configuration = engine × harness × channel`, but this
  is not mechanical-row evidence and **adds nothing to EXP-007**
  (`docs/experiments/exp-007-harness-portability.md`), which already
  declares the harness+channel confound and needs a real second-harness
  run, not another anecdote.

**Verdict: DELIBERATELY REJECT as evidence, WORTH STEALING as a to-try
list** (Pi/OM's live self-extension via docs-in-system-prompt is a
different, narrower idea, not evaluated here — no depth given in the talk).

---

## Verdicts summary

| Item | Verdict |
|---|---|
| Eira's per-station-gate absence (single send-gate) | DELIBERATE REJECT — our per-station gates serve an evidence-trail need Eira doesn't have |
| Eira's nightly dream-cycle consolidation | WORTH STEALING (shape only — mechanism undisclosed) |
| Public benchmark dashboards as substitution evidence | DELIBERATE REJECT — CLAIM-tier, never certificate-tier |
| Guardrail-violation-as-separate-axis, refusal-without-penalty (Automation Bench / Omniscience) | ALREADY DO (Answered/Silent/Absent) — CONFIRMED externally |
| Anthropic's own self-verification prompting guidance | ALREADY DO — CONFIRMED, vendor-sourced |
| Effort-level tuning against own evals (same engine, cheaper tier) | WORTH STEALING — cheap, unexercised |
| Managed Agents "Outcomes" verifier-in-clean-context | ALREADY DO (`cite.ts` drop-not-render) |
| Managed Agents "all-or-nothing" cost optimization | RENT — watch, not urgent |
| 0xSero's harness/engine anecdotes | RENT — no new evidence, EXP-007 still needs a real run |
| Karpathy talk (mislabeled) | N/A — does not address the registered question |

## Top 3 concrete changes

1. **`docs/experiments/` — declare EXP-009, effort-level substitution.**
   Belief: Fable 5.1 at "Low" effort satisfies `v2-requirements-checks` for
   station types that don't need deep reasoning (e.g. clause extraction),
   at materially lower cost than default "High." Falsifiable, pre-
   registered prediction: at least 2 of the 11 stations pass at Low without
   a requirements regression. Cheap to trial — same engine, per-message
   switch, no new cache cost (per FBVNS1l5Vb8's sourced claim). Loses if
   every station needs High to pass.

2. **`scripts/facts.mjs` — add a scheduled consolidation pass.** `npm run
   facts` already derives the justification graph from in-row names and
   reports `dirty` beliefs; it has no scheduled/nightly compaction
   analogous to Eira's dream cycle. Falsifiable EXP: run consolidation
   before and after on the same record snapshot — the derived `dirty`
   count must drop or stay flat, and a diff of the underlying append-only
   rows must be **empty** (projection changed, source didn't — Karant's
   own non-negotiable, this just tests it survives a new job).

3. **`docs/experiments/TEMPLATE.md` — add an explicit exclusion line.**
   "A public benchmark leaderboard number (Terminal Bench, Apex Agents,
   AA Omniscience, etc.) may motivate opening a trial; it can never stand
   as an EXP's own evidence." No new EXP needed — this closes a real gap
   IndyDevDan's talk exposed: nothing currently stops a future EXP file
   from citing a YouTube-summarized dashboard score as its "Invariants
   under test" evidence.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
