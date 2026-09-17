# Potentials — the option register

Anak, 2026-09-17: *"there are these things that have potential to get to
where we want it. We don't know yet. But if we want to realize that
potential, this is how we could do that."*

A **potential** is a capability we have IDENTIFIED but not PROVEN. Holding
it costs nothing; finding out costs a **premium** (a trial or an EXP).
This register exists so that "I want to explore X" resolves into a named
sequence of experiments instead of a fresh conversation.

Columns: **premium** = what finding out costs · **grade** = current
evidence (declared · scoped-heuristic · procedural · ran, per cn-11) ·
**exercise** = the EXP or trial that converts potential → certificate.
A potential that FAILS is kept with its failure, never deleted — a
declined option is information (see EXP-004).

## Live potentials

| # | potential | what it would give us | premium | grade | exercise |
|---|---|---|---|---|---|
| P-01 | **Intuit QuickBooks connector** (Claude skill, spotted 09-17) | accounting primitives without building them — **possibly the fastest path to Robert's deliverable** | $0 to add; unknown fit | declared | scope it against Robert's actual ask ONCE THE SCOPE EXISTS; then a fit-trial |
| P-02 | **Jev / TypeSafe** (waitlist) | point-shaped decisions at 20–200x cheaper, typed choice/score/bool with confidence, ~185ms, parallel evaluation; a Claude Code install path exists | $0 (early access; one reviewer got in within HOURS) | declared + API shape known (UNVERIFIED, from video) | **EXP-006** — runner COMMITTED, blocked only on the key |
| P-03 | **Code-context layer** — aider repo-map (OSS) vs Greptile (rented) | precise retrieval instead of grep; the biggest standing token lever | $0 both (50 free credits Greptile) | scoped-heuristic (recon) | retrieval precision@5 vs grep baseline on real questions |
| P-04 | **Mixedbread Stores** | rented KB retrieval — stop hand-designing storage | $5 credit free | scoped-heuristic | re-sync fidelity: does a Store stay a PROJECTION or drift into a second source? |
| P-05 | **claude plugin eval** (native harness) | operator-behavior graders with tool-use scoring, in CI | $0.20–1.50/run | scoped-heuristic | plugin-vs-no-plugin delta on one behavior case |
| P-06 | **Arize Phoenix** (self-host) | agent-trace capture + custom evaluators, $0 | $0, ~2GB RAM | scoped-heuristic | 10 real traces scored, cross-checked against record receipts |
| P-07 | **Inspect AI** (UK AISI) | strongest sandboxed eval environment | $0.50–2/run | scoped-heuristic | one case ×3 for determinism; JSON → Postgres |
| P-08 | **DSPy / TextGrad rubric optimization** | judge learns Anak's taste from labels instead of my paraphrase | $0 (free-tier inner calls) | declared | EXP-005 (needs ~30 labels; harvesting now) |
| P-09 | **Two-bot Telegram room** (A2A without a stack) | agent-to-agent delegation with human-in-loop escalation | $0 — infra we run | scoped-heuristic (recon) | two agents complete a delegated exchange; BOTH principals get a correct card |
| P-10 | **MCP registry listing** (official + Smithery/Glama/PulseMCP) | distribution of our read-only tools | $0 self-publish | scoped-heuristic | **BLOCKED ON A LICENSING RULING** — Karant is privately licensed (CLAUDE.md) |
| P-11 | **Temporal / durable execution** | journal resume + mid-run signals | $150 free credits | declared | FIRST prove our substrate lacks it: the mid-run-signal EXP on a live V2 run |
| P-12 | **promptfoo-action / claude-code-action** | eval-as-PR-gate with diffs; an ephemeral Claude in CI = a lifted operator | $0 action; model cost per run | scoped-heuristic | Bedrock-auth path (no long-lived key) proven on one PR |
| P-13 | **Harness swap** (Codex/Cursor as a second seat) | quota hedge + portability certificate | $0 (separate quota pools) | procedural (AGENTS.md auto-load PROVEN on Codex 09-14) | **EXP-007** (to declare): same task, both harnesses, scored on the behavior inventory |
| P-15 | **TrueForge** (TrueFoundry, MIT, TypeScript) — a SELF-HOSTED managed-agent runtime | the missing seat-engine: our channel in front, any model behind, on our own body. HTTP API + TS SDK + local SQLite; models incl. local (Ollama/LM Studio); MCP connectors; skill.md import. Directly answers the channel-independence gap | $0, `npx` local | scoped-heuristic (one sponsored video, transcript on file) | **primary, decisive**: a Telegram message answered end-to-end by a self-hosted TrueForge agent with NO vendor harness in the loop. **secondary**: their benchmark claim — same model, 10M tokens/run on Claude Managed Agents vs 3.8M on TrueForge (30% cheaper at equal accuracy; 75% with GLM 5.2) — THEIR numbers, sponsor-adjacent, unreplicated |
| P-16 | **CLI-proxy pattern** (e.g. `cli-proxy-api`) — a LOCAL server that lets one harness call another harness's model | **engine swap WITHOUT a harness swap**: keep Claude Code's tools and our channel, point its base URL at a local proxy, and drive a different engine on a DIFFERENT subscription quota. Makes `engine × harness × channel` independently settable — the axes stop being welded together | $0 (brew install; uses an existing subscription, not API rates) | declared (one video walkthrough, transcript on file) | run one real task through the proxy and score it on EXP-007's scorer; loses if output quality or route discipline drops vs baseline. **GATED ON A RULING, NOT A TEST** — see the ToS note |
| P-17 | **Agent-run video production** (hyperframes-style skills + browser recording + Mixkit free music) | product-demo and marketing video as a deliverable: WWP demos, Karant's own launch material, possibly assets inside P'Top's DR marketing plan | $0 tooling (free music source; browser recording); costs are model tokens | a 30s product-demo video for one real client artifact, judged by the client — not by us |
| P-18 | **Local MoE inference on owned hardware** (Qwen 3.5 35B-A3B via Flash-MoE / Flash-iOS; expert streaming off SSD) | a THIRD answer to the Thai cost barrier besides cheaper APIs and free tiers: inference on hardware a client already owns — no per-token bill, no quota, no data leaving the building (which also answers the zero-retention objection that rules out managed agents) | $0 software; needs a paid Apple developer account for the iOS route; real constraint is THERMAL (reviewer: "the phone gets hot literally from saying hello") | demo shown, one device: 11 tok/s on iPhone 17, 1.4GB resident of a 35B model | run a Thai-language task on a local MoE and score it against our answer contract; loses if Thai segmentation/NFC handling degrades or throughput is unusable for a real document |
| P-14 | **Close (CRM)** / **Leadfeeder** / **Unsplash** connectors | pipeline mgmt · visitor→lead signals · stock imagery for deliverables | $0 to connect; vendor plans vary | declared | only worth exercising when a NAMED client need exists — no speculative trials |

## Exercised — kept for their evidence

| potential | outcome |
|---|---|
| Supadata (video-in) | **PASS** — 9/9 transcripts, $0, key already held (trial ledger 09-17) |
| AWS Fargate as a body | **PASS** — EXP-003, ephemeral task beat the record, IAM already sufficient |
| Free-tier model as a judge | **FAIL (scoped)** — EXP-004: two free models mis-graded the approved card with rubric v1; suspect relocated to the RUBRIC. Certificate binds that pair only |
| Daytona as a body | **SUPERSEDED** — credits depleted; Fargate is the successor venue |

## Doctrine note on P-15 (the one that could bite)

TrueForge stores agent definitions and session history in its OWN store.
That is state. Adopting it is only legal under our rules if that store
stays a CACHE/PROJECTION and the record remains the substrate — the
moment a fact is born inside TrueForge and nowhere else, it has become a
second source of truth (the disease [[The projection law]] exists
against). Any trial must declare which side of that line it sits on
BEFORE it runs. Note also: sandboxes are "light at the moment" by the
reviewer's own account, and the cost benchmark is the vendor's own.

## Ruling owed on P-16 (Anak's call, not mine)

The CLI-proxy pattern routes a *subscription* login through a *different*
client. That may breach the provider's terms of service — it is exactly
the kind of clause that says a plan is for use through their own
interfaces. I am not able to resolve that from here and will not treat
silence as permission: **P-16 stays unexercised until Anak rules on it**,
knowing what it would buy (a second quota pool without leaving our
tooling) and what it risks (an account, and the appearance of it). The
adjacent no-risk version, if the ruling goes against it, is the plain
[[Harness swap]] — drive the other harness directly, in its own client,
which is EXP-007 and is already prepared.

Second, smaller note: the proxy holds your auth on localhost. Even with a
favourable ruling, that is a credential-bearing local service, which our
own doctrine says to place deliberately rather than casually.

## How to use this register

1. Anak names a direction ("I want to explore retrieval").
2. The matching potentials' **exercise** column becomes an ordered EXP
   sequence — cheapest-and-most-discriminating first.
3. Each EXP runs through `exp-check`, produces a scoped certificate, and
   the row moves to *Exercised* with its outcome either way.
4. New tools spotted anywhere (a connector list, a talk, an ad) enter
   here as a row FIRST — a potential is filed before it is argued about.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
