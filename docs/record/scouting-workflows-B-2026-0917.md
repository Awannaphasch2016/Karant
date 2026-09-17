# Scouting workflows — batch B (2026-09-17)

Five David Ondrej-channel interviews. ANECDOTE, not measured study — value is
convergence across independent practitioners, not any single claim. Numbers
below are quoted and marked HIS CLAIM where asserted without external check.

Source: `/tmp/claude-1000/-workspaces-karant/transcripts/{FU5_kpTAVDo,EWk9PBbKqzc,nQwJVHCtDDY,PzVV4X37ihg,mMuuLocDkog}.txt`

---

## 1. Per practitioner

### Thorsten Ball — founding engineer, Amp (Sourcegraph)
- Model dial low/med/high/ultra picked per task; **"Oracle"** = standing
  reviewer sub-agent
- **"I don't use any custom slash commands. I don't use any skills, really.
  I don't have any MCP servers."** — refuses the category
- "Orbs" = remote sandboxed sessions per conversation; **no worktrees** —
  "we don't do any work tree or checkout management right now"
- "Puck" = meta-agent spawning/messaging other agents (agent-to-agent comms)
- Review = read e2e test output, spot-check architecture, screenshots
  (light/dark) rather than click through manually
- HIS CLAIM: **"99% is written by AI"** (internal poll)
- Predicts local dev is "going away"; stopped micromanaging model
  syntax/style ("diminishing returns")

### swyx (Shawn Wang) — founder, AI Engineer conference; adviser, Cognition
- One high-focus task + many parallel background tasks ("some sort of ADD")
- Loops vs **"loops that generate loops"** (credits Boris Cherny) — write a
  loop that writes prompts, not just a prompt
- Named recurring loops: weekly grill-me/interview-me, free competitor
  research, "closing the SDLC" (wire prod error logs back to the agent)
- Refuses to delegate data-model understanding: "make sure you fully
  understand ... everything that gets logged"
- Manual dogfooding mandatory: "clicking through every button"
- HIS CLAIM: token-billionaire (1B tok/wk) cohort expected ~50, got "~300"

### Matt Pocock — AI Hero, dev educator, `mattpocock/skills` maintainer
- Claude Code, Opus 4.8 medium; deliberately **waits ~1 month** before
  adopting a new frontier model
- **Ability skills** (model self-invokes, leaks into every context) vs
  **procedure skills** (human invokes) — prefers procedures, names
  Superpowers as the opposite school: "I don't want to delegate my thinking"
- "Sand Castle" — own tool, agents in Docker/Podman sandboxes + GitHub
  Actions PR-review sub-agents
- Rejects single infinite "Ralph" loops for AFK work; prefers a **queue**
  of scoped GitHub-issue tasks
- Voice: "Whisper Flow... a skill that is actually overpowered"
- Closing advice: **delete every skill/plugin/MCP/CLAUDE.md, observe the
  bare agent, re-add deliberately**
- Ousterhout tactical/strategic split: AI ate tactical, humans keep strategic

### Mickey — senior developer (@resmicke)
- Cursor (HIS CLAIM: beats Claude Code and Codex on same models per
  "benchmarks done by actual developers"); GPT-5.5 XH for backend, Opus 4.7
  Max for UI — explicit per-task model split
- `npx open-source <repo>` pulls dependency **source code** (not docs) into
  a `repos/` folder; prompts say "reference the code base"
- Deliberately **thin AGENTS.md** — no stack description, only non-obvious
  project facts, because models infer the stack fine
- Watches context-window % live, **starts a new session instead of
  `/compact`**, citing a Claude Code dev who does the same
- Service-layer skill run after every feature to force reuse over rewrite
- Greptile PR review (1–5 score) + **"Grep Loop"** skill: fix, re-review,
  repeat until 5/5 — bounded by feature size, not infinite
- Picks "codified" stacks (Svelte, Convex — "everything is code") to
  maximize agent-readable context
- Named refusal: **"never install a package that is younger than 14 days"**

### Pedro — founder, Magic Path; ex-Anthropic
- Dropped Claude Code for Codex 5 months ago: **"I haven't touched cloud
  code in like 5 months"** — cites lower token use, less bloat (no external
  benchmark)
- Keyboard **text-replacement macros** for recurring prompts (absorb,
  spawn-parallel, PR, cherry-pick) — prefers these to skills: "why would I
  use skills ... this is basically what that's doing"
- Smartest model plans (5.5 high), downgraded model implements (low)
- Dispatches tasks from the Codex mobile app away from keyboard
- Distribution: sub-60s Screen Studio demos on X for alpha, YouTube for
  retention/customers (HIS CLAIM: 7x longer watch time)
- Beta-tests with ~20 Discord members before shipping
- Refusal: standalone web UI, favors embedding in existing agent harnesses;
  "perfect is the enemy of good"

---

## 2. Practice table

| Practice | Ball | swyx | Pocock | Mickey | Pedro | Evidence given |
|---|---|---|---|---|---|---|
| planning-before-code | not-mentioned | ✓ | ✓ | ✓ | ✓ | Pocock: grill-me+PRD skill; Mickey: explicit plan; Pedro: high-model plans/low implements |
| spec/PRD written first | ✗ | not-mentioned | ✓ | not-mentioned | not-mentioned | Pocock names a PRD skill |
| parallel agents | ✓ | ✓ | ✓ | ✓ | ✓ | Puck/orbs; background tasks; Sand Castle+GHA; "multiple threads"; spawn-multiple macro |
| worktrees/isolation | ✗ | not-mentioned | ✓ | not-mentioned | not-mentioned | Ball refuses explicitly; Pocock: Docker/Podman named |
| context-file size discipline | ✗ (none used) | not-mentioned | ✓ | ✓ | not-mentioned | Pocock delete-rebuild ritual; Mickey deliberately thin |
| subagent delegation | ✓ | ✓ | ✓ | ✓ | not clearly | Oracle+Puck; Devin (general); GHA bot; Greptile+Grep Loop |
| custom slash commands/skills | ✗ | not-mentioned | ✓ | ✓ | ✗ | Ball/Pedro refuse; Pocock/Mickey build and ship |
| TDD / tests-first | not-mentioned | not-mentioned | not-mentioned | ✓ (observed) | not-mentioned | Mickey: strong models write tests unprompted, not his own ritual |
| code review ritual | ✓ | ✓ | ✓ | ✓ | not-mentioned | screenshots+e2e; manual click-through; GHA bot+video; Greptile gate |
| voice input | not-mentioned | not-mentioned | ✓ | not-mentioned | not-mentioned | Pocock: Whisper Flow, quoted |
| model choice per task | ✓ | ✓ (implicit) | ✓ | ✓ | ✓ | universal — some form of tiering by all five |
| cost/quota management | loose | ✓ | not-mentioned | ✓ | not-mentioned | token-billionaire culture; context-window budgeting+subscription advice |
| session hygiene | not-mentioned | not-mentioned | not-mentioned | ✓ | not-mentioned | Mickey avoids /compact, restarts instead |
| memory/notes system | ✗ | not-mentioned | ✓ | not-mentioned | not-mentioned | Pocock: teach skill's mission.md + learning record, stateful |
| refusing certain automation | ✓ | not-mentioned | ✓ | ✓ | ✓ | each names a specific refusal with a reason |

---

## 3. Where they contradict each other

- **Skills as a category.** Ball/Pedro refuse skills-slash-MCP as overhead;
  Pocock/Mickey depend on them daily. Pedro's macros are a deliberate third
  mechanism, not a maturity gap.
- **Infinite loops.** swyx recommends "loops that generate loops" as
  frontier practice; Pocock and Mickey both reject the single infinite
  "Ralph" loop ("we've all seen where that led us") for a bounded queue or
  score-gated loop.
- **Model-adoption speed.** Pocock waits ~1 month before a new frontier
  model; Ball/Mickey/Pedro treat "run the newest model now" as near-default.
- **Where work happens.** Ball: local dev "going away," all-remote orbs, no
  worktrees. Pocock/Mickey: still primarily local sessions, sandboxes as an
  AFK add-on.
- **Which harness wins.** Pedro dropped Claude Code for Codex; Pocock stays
  on Claude Code/Opus; Mickey claims Cursor beats both. No consensus even
  among people optimizing the same axis.
- **Oversight direction.** Ball has scaled back close review ("diminishing
  returns"); swyx and Pocock argue oversight should stay tight or grow as
  capability grows.

---

## 4. Against our practice

| Karant practice | Verdict | Why |
|---|---|---|
| One-door routes table | ALREADY DO | No comparable interface discipline surfaced here |
| Append-only Postgres record | ALREADY DO | Closest analog, Pocock's flat-file mission.md, is weaker (single-user, no RLS) |
| Pre-registered EXPs (N/C/M) | ALREADY DO | None of the five run anything like a controlled experiment |
| CI behaviour evals | WORTH STEALING (refinement) | Grep Loop / GHA bot both "iterate to a numeric gate"; ours are mostly one-shot pass/fail |
| Telegram card seat | ALREADY DO | Pocock's "push checkpoints right, never remove observability" reinforces it; nobody argues zero human seat |
| 64KB AGENTS.md constitution | REJECT shrinking; STEAL the discipline | Ball runs with none, Pocock deletes-and-rebuilds, Mickey keeps his thin — but ours is accumulated decisions, not project state, so size doesn't transfer. Their shared discipline of testing behavior *without* the file is worth adopting as a canary |
| Subagent delegation, cheap engines | ALREADY DO | Matches Pedro's plan-high/implement-low split and Ball's Oracle pattern |
| Claims carry evidence | ALREADY DO, reinforced | Grep Loop, GHA bot, and swyx's user-testing insistence converge independently — strongest agreement in this batch |

---

## 5. Top 3 steals

1. **Score-gated re-attempt loop for CI evals.** Steal Mickey's Grep Loop:
   agent reads an external reviewer's numeric score, fixes flagged items,
   re-submits, bounded by threshold not iteration count. Apply to
   `src/lib/factory/buildability.ts` / `buildability-checks`: add an
   autonomous re-attempt cycle gated on finding-count, replacing the
   current one-shot report.

2. **Periodic "delete and observe" canary for AGENTS.md.** Steal Pocock's
   ritual: run a scratch session with `AGENTS.md` unlinked, diff what the
   agent does differently, find load-bearing vs dead sections. New script
   `scripts/agents-md-canary.mjs`, logged like other canaries — tests the
   constitution instead of assuming size equals value.

3. **Fixed prompt-macro library for cheap-engine payloads.** Steal Pedro's
   text-replacement macros: a short named set of templates (digest/absorb,
   plan-for-implementer, spawn-parallel, cherry-pick) for payloads already
   sent to cheaper delegate engines, as literal files under
   `.claude/commands/`. Fixed templates cut run-to-run variance and cost
   nothing in context (no leaked skill description).

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
