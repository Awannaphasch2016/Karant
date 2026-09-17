# Scouting: agentic-engineering workflows — batch A (2026-09-17)

Source: four David Ondrej-channel interviews/monologues (ANECDOTE, not
measured study — value is convergence across independent practitioners, not
any single claim). Comparable to a sibling scout covering five other
practitioners; same practice vocabulary used so tables merge.

Transcripts: `SxuQs9GGYbk` (Armin Ronacher/Pi), `c9nRxEy1kUY` (Ondrej's own
setup), `QBfXiWvM0qc` (Alex Lieberman + Dan, 10X), `xgkjtF89-44` (Dex Horthy,
HumanLayer).

## 1. Per practitioner

**Armin Ronacher ("Armen")** — creator of Flask, founder of Arendelle (Pi
Agent). Explicitly does **not** run a software factory: "I don't run a soft
factory... I haven't succeeded." Mostly local/desktop, SSH/Tailscale to a
Linux box, not cloud dev envs — recounts a peer whose cloud env "never
actually managed to set up Postgres ever, it just mocked out everything."
Most of his time is investigation/design with the model producing reports,
not code gen — "very conservative." Rejects "memory" as a category, prefers
giving agents DB access instead. Dislikes lock-in: "serverside compaction...
creates a non-portable session." HIS CLAIM: "my sessions are not getting any
cheaper." No named review ritual, parallel-agent count, or skills system —
genuinely absent, not inferred.

**David Ondrej** — content creator, Vecto Labs, claims "6,775 sessions."
Interfaces: BB (multi-vendor, remembers worktree per repo, queues prompts);
Herder ("tmux for agents") on a self-hosted VPS via SSH — chosen after
Cursor's app crashed past 5 worktrees. HIS CLAIM: worktrees unneeded under
~15 agents; 20-30+ needs them or agents overwrite each other. Model-per-task
map: Fable for planning, Codex max-effort for hard bugs, Grok 4.6 default,
Kimi K2/K3 frontend. Skills: Total Review (two reviewer models run once,
merged, **never recursive** — "you'll never ship anything, these models will
hallucinate problems that don't exist"); Ask-and-Build (forces human
decision-points before building — "AI... has no taste, no good judgment");
Global Agent Guardrails (pre-tool-call hook blocking dangerous
delete/git/exec patterns); Push-Lock (flock — one agent at a time may
merge→push→deploy). Refuses agents write access to prod DB; refuses to let
the harness auto-pick sub-agent models. Fights test-bloat: GPT-family models
add tests indiscriminately, "you almost have to forbid" it. Voice input
(SuperWhisper) + Raycast snippets for repeated prompts.

**Dex Horthy** — HumanLayer/Riptide, coined "context engineering,"
co-authored 12-Factor Agents. Four-stage design-before-code, always before
letting the agent "go cook": (1) PRD + HTML mockups, (2) architecture in
chat, (3) **program design** — type/method signatures only, no
implementation, so "a human [can] quickly read and decide is this right or
wrong," (4) vertical slices — stub endpoint→stub frontend→wire→real logic,
never build DB→services→API→frontend all at once untestable until the end.
HIS CLAIM: kept the whole design conversation to "43,000 tokens" while
already deciding most of it. Session-reset heuristic: "around 100,000
tokens, about 50% of the context window... time to compact," though with
practice he now goes "200, 300k." Review is not universal — ships small
frontend changes straight to prod on confidence, brings in a **second
frontier model** when uncertain. Names a real failure: a "light software
factory" (reviewing plans/tickets, never code) shipped a bug in July 2025
that took "weeks" to fix — "the odds of this happening... are much higher
than the odds of it not happening." Context files: `docs/adr`,
`docs/external` (env-var shapes not values, payment setup); session-start
hooks pull fresh context deterministically, "free, doesn't cost inference."
No stated parallel-agent count or worktree mechanics — a real gap.

**Alex Lieberman (Morning Brew) + Dan** — 10X, enterprise AI consultancy.
"The percentage of time you spend engineering the markdown should be higher
than... executing code." A separate git repo per engagement holds epics,
specs, conventions, docs — Dan's demo: "six epics... 20 specs... 35 docs."
Workflow: hours writing plans, then `/goal /10xprocess/execute project
spec`, unattended overnight run, tickets self-move in Linear with an audit
trail. Session-start hook auto-loads the full context packet every session.
`10x validate`: "hundreds of rules," "linting for your SDLC... not just the
code" — flags when a spec's *authored* status disagrees with its *derived*
status (computed from child tickets). Content pipeline mirrors the same
architecture: persona-skills interview the human, a five-persona "writer's
council" scores drafts, under 9/10 loops back, `contentlessons.md` persists
feedback. Dan's refusal/warning: an engineer "with really bad tendencies...
leans hard into AI, that's actually going to amplify those bad tendencies
times 100." Alex's oversight pattern: "build as much as possible yourself,
and once you're blocked... walk me step by step." HIS CLAIM: typical first
engagement commits "$5-10 million worth of token spend."

## 2. Practice table

| Practice | Armen | Ondrej | Horthy | Lieberman/Dan | evidence |
|---|---|---|---|---|---|
| planning-before-code | ✓ | ✓ | ✓ | ✓ | Horthy: named 4-stage, demo; others: assertion |
| spec/PRD written first | not-ment. | not-ment. | ✓ | ✓ | Horthy: PRD+mockups; 10X: counted repo |
| parallel agents | ✗ (no factory) | ✓ (15–30+) | not-ment. | ✓ (overnight) | Ondrej: numeric claim; 10X: demo, no count |
| worktrees/isolation | not-ment. | ✓ | not-ment. | not-ment. | Ondrej: threshold rule |
| context-file size discipline | not-ment. | not-ment. | ✓ | not-ment. | Horthy: 50%-window heuristic, numeric |
| subagent delegation | not-ment. | ✓ (refuses auto-pick) | thin | not-ment. | Ondrej: named refusal, quote |
| custom skills/slash cmds | ✗ (Pi stays 4 tools) | ✓ | ✓ (hooks, docs/adr) | ✓ (10x CLI) | Ondrej/10X: named+demo |
| TDD/tests-first | not-ment. | ✗ (fights bloat) | ~ (testable slices, not literal TDD) | not-ment. | Ondrej/Horthy: named practice |
| code review ritual | thin | ✓ single-pass, no recursion | ✓ second-model, failure story | ✓ validate + recursive-to-9/10 | quoted in all three |
| voice input | not-ment. | ✓ SuperWhisper | not-ment. | not-ment. | Ondrej: named tool, numeric |
| model choice per task | not-ment. | ✓ explicit map | ✓ by confidence | ✓ (Fable for review) | assertion, all three |
| cost/quota management | ✓ (spend not falling) | ✓ (tier table) | not-ment. | ✓ ($5–10M commit) | Ondrej: numeric table |
| session hygiene | ~ (durability unsolved) | not-ment. | ✓ named, numeric | not-ment. | Horthy strongest |
| memory/notes system | ✗ (rejects "memory") | ✓ ADRs, tracker | ✓ docs/adr, docs/external | ✓ contentlessons.md | named files, all three |
| refusing automation | ✓ no cloud envs, no factory | ✓ no prod write, no auto-model | ✓ refuses never-reading-code | ✓ warns harness amplifies bad judgment | named refusal + reason |

## 3. Where they contradict each other

- **Parallelism.** Armen has not succeeded at a multi-agent factory and
  frames that as a choice, not a gap; Ondrej treats 20–30 concurrent agents
  as routine; 10X runs whole projects unattended overnight.
- **Local vs. cloud.** Armen actively avoids cloud dev envs, citing a
  first-hand Postgres-never-ran failure. Ondrej's whole second half argues
  cloud/VPS-persistent agents are where everyone is going. Neither answers
  the other's failure mode.
- **Memory.** Armen rejects "memory," prefers direct data access. Ondrej and
  10X both lean on persistent notes files (ADRs, `contentlessons.md`) that
  function as memory in everything but name.
- **Review convergence.** Ondrej's hard rule is exactly one pass, never
  recursive — iterating "will hallucinate problems that don't exist." 10X's
  writer's council loops until 9/10 by design. Nobody reconciles when
  recursion helps versus manufactures phantom findings.
- **Harness autonomy.** Ondrej refuses to let any harness auto-select
  sub-agent models. 10X's meta-harness is built to route/validate/execute
  with minimal manual intervention once the spec is written. Opposite
  defaults on how much autonomy the orchestration layer gets.

## 4. Against our practice

- **Pre-registered plans (SPRINTS.md, PHASE-1.md, docs/adr/).** ALREADY DO —
  matches Horthy's PRD-first and 10X's epics/specs repo structurally.
- **Program-design layer (signatures only, no impl, human-skims first).**
  WORTH STEALING — nothing sits between a spec and full Execute output;
  Horthy's stage 3 is a cheap, concrete gate.
- **Context-window compaction heuristic.** WORTH STEALING — CLAUDE.md has no
  stated token-budget rule for when a session should restart.
- **Push-Lock (single-pipeline flock).** WORTH STEALING —
  `local-build.ts` already runs `npm install`/`build` in Karant's own
  process with nothing stopping two concurrent runs racing on shared state.
- **`10x validate` authored-vs-derived drift.** ALREADY DO — this is
  `src/lib/workflow/attention.ts` / `0060_decision_points` in different
  words; strong independent convergence on the same fix.
- **Sub-agent model control.** ALREADY DO — matches "subagent delegation to
  cheaper engines with small payloads" as deliberate, not inherited.
- **Recursive review-until-threshold (10X's 9/10 gate).** DELIBERATELY
  REJECT — a model's subjective score is exactly what "a cast is a promise,
  not a check" warns against; citation validation already refuses
  unresolvable claims rather than scoring confidence.
- **Unattended overnight `/goal ... execute`.** DELIBERATELY REJECT —
  contradicts "never claim completion" and asks-stop-the-walk (0056): a
  stalled run should raise an ask, not run to morning unsupervised. Karant
  has no production execution environment at all.
- **Subscription-stacking (Ondrej's $10→$210 ladder).** Not applicable —
  Karant is metered on `usage_ledger`/`idempotency_key`, the structural
  opposite of personal subscription arbitrage.
- **Voice input / text-expansion.** Not applicable — personal ergonomics,
  no analogue in a server-side product.

## 5. Top 3 steals

1. **`src/lib/factory/v2-bundle.ts`** — add a program-design gate to
   Execute's prompt: a signatures-only, no-implementation blob (types,
   method signatures, file placement) as a checkpoint before full
   generation, mirroring Horthy's stage-3.
2. **`CLAUDE.md`, Working agreement** — state a context-window compaction
   threshold (Horthy's ~50%-of-window heuristic as a starting number) for
   when an agent session should summarize and restart.
3. **`src/lib/factory/local-build.ts`** — add a flock-style single-run lock
   (Ondrej's Push-Lock) so two concurrent factory runs on one dev machine
   cannot race on shared `npm install`/`build` state.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
