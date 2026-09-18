# Scouting: agent protocols & measurement — 2026-09-17

Sourced from four World's Fair talk transcripts (verbatim/paraphrase, no
timestamps — single-blob transcripts):

- `YkNulwcc5jk.txt` — "ACP: The Universal Remote Control for AI Agents", Alex
  Hancock (Block/Goose, MCP Rust SDK maintainer)
- `lbaXnx0KLA8.txt` — "MCP Apps: Give the Model Data, Give the User a UI",
  Dustin Mihalik (Indeed AI platform)
- `8KkibGU_DDY.txt` — "Mousepower: agents that can't be measured, can't be
  managed", Maximillian Piros (Utri) — HIGH WEIGHT
- `H7vFrcNWXzs.txt` — "Building ambitious software", Jonathan Kelley (Dioxus
  Labs / Cognition)

Doctrine applied: projections not second sources of truth; free-first ladder;
claims carry evidence; absent ≠ zero. Speaker claims about their own product
are **CLAIM**; anything unchecked against a primary source is **UNVERIFIED**.

## 1. ACP — Agent Client Protocol (Block/Zed/JetBrains) — a naming collision

**Not the ACP we already filed.** `docs/record/a2a-ecosystem-recon-2026-0917.md`
row 3 covers IBM/BeeAI's Agent Communication Protocol — "Deprecated/archived
… joined A2A under LF AI & Data in August 2025 … Do not build against ACP."
This talk's ACP is a **different protocol, same acronym**: proposed by Zed and
JetBrains for client↔harness control, alive, with Block/Goose now
contributing (speaker maintains Goose and the MCP Rust SDK).

**Correction, stated out loud:** our earlier recon's "do not build against
ACP" is correct only for IBM/BeeAI's ACP and says nothing about this one.
Recommend a one-line footnote on that row pointing here.

**Mechanics.** Standardizes client↔harness, not agent↔agent: "we don't yet
have a good solution or a standard for client software to tell agents what to
do." Origin motive: editor vendors wanted ONE client implementation driving
ANY harness (Goose, Codex, Poolside). JSON-RPC; sessions; user messages in,
text/image/audio + tool-call notifications + permission requests out;
extensible via underscore-prefixed custom methods so common usage can later
be standardized. Transport: stdio locally plus a newly-landing HTTP +
WebSocket remote transport — demoed two clients (Zed, a Poolside terminal
client) driving the same Goose harness identically (**CLAIM**, live demo).
The speaker's four-part stack — client / harness / tools (MCP) / model — maps
onto our `configuration = engine × harness × channel` (their "client" ≈ our
"channel").

**Vs. MCP and A2A:** MCP = agent↔tools. A2A (our own recon) = agent↔agent,
point-to-point, no room primitive. ACP is the layer above the harness: one
driver, several harnesses. Path to "our channel, any harness"? Only half — it
standardizes client→harness, not the channel side (still ours to build), and
it's moot with a single harness in play. **RENT, not urgent**: watch, adopt
only if/when a second harness joins Claude Code.

## 2. MCP Apps — interactive UI in a tool response (Indeed)

Base failure without it: the model can't see what it rendered. Rule 1:
"anything that you show to the user also needs to be provided as data to the
model" — `structuredContent` (plain MCP data) plus a `resourceUri` (HTML),
kept in sync. Rule 2: the tool **description** must say results are already
rendered, or the model narrates the data again in text underneath its own
widget. Rule 3, framed as superseding the others: **separate data tools from
rendering tools.** A search tool returns no UI and can be called repeatedly;
a separate `render_*` tool takes IDs. Without the split, the model sees its
own widget on screen and stops doing the multi-query work it would do in
pure text MCP — Indeed's own regression: 15 searches + a synthesized table
(text-only) collapsed to one search + "already displayed" once naive
MCP-apps rendering was added. `updateModelContext` (one string, appended
across events) reports **user interactions with the rendered UI** back to
the model — without it, "write a cover letter for this job" after a click has
no referent.

## 3. Mousepower — full extraction (HIGH WEIGHT)

**Frame:** an ROI-communication problem, not a capability problem — "we
probably are selling tokens… is it really representative of all the people
out there who have never touched an agent yet?" (room-of-early-adopters bias
named directly, Upton Sinclair quote).

**Rejected proxy #1 — raw token spend.** "tokens are… just an output and…
need to then be traced very cleanly to an outcome." Cites Coinbase routing
cheap-vs-frontier models by difficulty (**CLAIM/secondary**, "chart floating
around on X") as a good start, still upstream of outcome-tracing.

**Rejected proxy #2 — a literal cursor/mouse-efficiency metric.** Built as a
joke, called "a fool's errand… information space is just too high
dimensional." The talk's title metric is explicitly NOT the answer — a
Watt's-horsepower-style rhetorical device: unscientific but
adoption-unlocking, not an engineering measurement.

**The actual mechanism — an uncertainty 2×2.** Axis 1: uncertainty in the
**steps** to do a task (low = booking a flight, fixed slots; high = painting
a masterpiece, no fixed path). Axis 2: uncertainty in the **acceptance
criteria** (clean rubric, or does checking require redoing it). Low
step-uncertainty → "why would you waste tokens, just write a script." High
step-uncertainty → "out of distribution in pre-training… sparse rewards for
RL" — bad agent task. High acceptance-uncertainty → "verification is
indistinguishable from execution… to verify it was useful a person pretty
much has to do the work again." **Sweet spot**: moderate step-uncertainty +
low acceptance-uncertainty — "the shape of an NP-style problem… easier to
verify than to execute" — so "you don't just build the agent, you… build the
agent that verifies the work of the agent."

**What breaks without this**: code review, industry-wide — "even Anthropic…
admitted that they've not solved code review" — gains from faster generation
don't surface because verification wasn't scaled in tandem: "we generate all
this code but… we don't know that enough of it is good to justify the
spend." No final metric offered ("this is a thought starter… still in the
works") — use the 2×2 as a **prioritization lens**, not a scoring rubric.

### What this hands our behavior-evals + ledger

`scripts/behavior-evals.mjs` (7 graders, reads the append-only record over
PostgREST, exits nonzero on FAIL) and `scripts/ledger.mjs` (lines 8-11:
main-loop token counts unreadable from inside; spend recorded as
ATTRIBUTED-BUT-UNMETERED, "never as zero"):

- **The unmetered-main-loop gap is proxy #1 rejected from the other
  direction.** They reject token counts as untraced to outcome; we're
  structurally missing main-loop counts. Both point the same way: stop
  chasing the input metric, build an **outcome grader** independent of spend
  (did the run produce a fact the record can point to — a merged PR, a
  resolved gap — regardless of tokens spent). This doesn't recover the
  number; `ledger.mjs`'s "absent, not zero" is already the doctrine-correct
  answer, and Mousepower's argument is a reason not to chase it further.
- **Grader we lack, named by their 2×2**: none of our 7 graders classify a
  task by step- × acceptance-uncertainty. Tagging behavior-inventory rows
  this way would surface which MUST rows sit in "just write a script"
  territory (low/low) — those may not need an agent-shaped grader at all.
- **Sharpest steal — verifier-checks-agent.** For low-acceptance-uncertainty
  tasks, a second cheap grader checking the first agent's output is cheaper
  than a human redoing the work. Grader 1 already does this in miniature
  (pure record read, no vendor call) — but all 7 check **process compliance**
  (a beat happened, a canary fired), none check **work quality** (a
  delivered artifact matches what was asked). Concrete gap: automate
  "reviewed is not runs" for closed gaps — check the cited evidence
  actually supports the closure claim.

## 4. MCP Apps and the READ-ONLY covenant — the question that matters

`mcp/index.mjs` (11 tools + 6 prompts, header: "No tool here starts a run,
opens a gate, or spends [a paid resource]") plus `mcp/ops-server.mjs` (6
tools wrapping our CLIs). **Does interactive UI in a tool response smuggle an
action past the read-only covenant?**

MCP Apps' mechanism: a tool returns `structuredContent` + `resourceUri`
(rendered client-side) and interactions are fed back via
`updateModelContext` — text the model reads and decides whether to act on
through the ordinary tool-call path. **The widget itself does not call a
server tool directly** in what this talk describes, so the transport doesn't
bypass the covenant by itself; it would only be violated if we wrote a tool
whose result IS a "run this gate" button — a design choice, not a spec flaw.
Risk is identical in kind to a tool's text output recommending an action; MCP
Apps just makes it more persuasive (clickable vs. a paragraph).

Where it could actually threaten the covenant: if a rendered widget's HTML
embeds its own `fetch()` to a write endpoint, bypassing both the model and
the tool-call audit trail. That's a property of the HTML we'd serve, not of
the spec — as dangerous as any page embedding a write call, prevented the
same way: audit served resources for outbound calls to anything but the
read-only tool surface.

**Implication**: MCP Apps is attractive for rich rendering (a run card, a
factory-floor row, a citation) and nothing in the mechanism forces a write.
If ever added here, the covenant survives IF (a) no served HTML resource
embeds a fetch to a mutating route, and (b) `updateModelContext` payloads
are treated as untrusted data the model reasons over, never as an
instruction — the same "data, never instructions" rule CLAUDE.md already
states for artifact-database rows, extended to a new surface.

## 5. Verdicts

| Idea | Verdict | Why |
|---|---|---|
| Block's ACP (client↔harness) | RENT — watch | Solves a problem we don't have with one harness; adopt if a second harness joins Claude Code. |
| ACP disambiguation footnote | WORTH STEALING | Cheap; prevents conflation with IBM/BeeAI's archived ACP. |
| MCP Apps pattern (data+resource+updateModelContext) | WORTH STEALING, cautiously | Extends the covenant if the write-boundary discipline (§4) is written down, not implicit. |
| Data/UI tool split (Indeed Rule 3) | ALREADY DO, partially | Our 11+6 split already separates read/write shape; "render tool silences exploration" is a new lesson. |
| Literal cursor-efficiency metric | DELIBERATELY REJECT | Speaker rejects it himself — rhetorical device, not a metric. |
| Uncertainty 2×2 as task-classification lens | WORTH STEALING | Cheap to apply to `behavior-inventory.md`; fits "claims carry evidence" / "absent ≠ zero." |
| Chasing recoverable main-loop token counts | DELIBERATELY REJECT | Structural gap, not a bug; converges with "absent, not zero" already in `ledger.mjs`. |
| Verifier-checks-agent pattern | WORTH STEALING | Directly closes our process-vs-quality grading gap. |
| "Tools shift time to architecture, not typing" (Dioxus) | ALREADY DO | Corroborates "reviewed is not runs" / plan-before-building; no new action. |

## 6. Top 5 by value-per-effort

1. **ACP disambiguation footnote.** File:
   `docs/record/a2a-ecosystem-recon-2026-0917.md`, IBM/BeeAI ACP row —
   append: "Not to be confused with Block/Zed/JetBrains' Agent Client
   Protocol (client↔harness, alive) — see this file §1." Trivial edit;
   correction of our own record, no EXP needed.

2. **Tag `docs/agents/behavior-inventory.md` rows with their Mousepower
   quadrant.** Falsifiable **EXP-007**: for rows in
   low-step/low-acceptance-uncertainty, check whether a plain script could
   replace the grader. Pre-register a prediction (e.g., "≥2 of 7 current
   graders are script-shaped") before auditing.

3. **Add a work-quality grader to `scripts/behavior-evals.mjs`** (grader 8):
   check a closed gap's cited evidence actually supports the closure claim.
   Falsifiable **EXP-008**: run against the last 10 closed
   `docs/record/gaps.jsonl` items; pre-registered prediction: at least one
   FAILs — a 10/10 PASS on first run signals the grader is too weak, not
   that the record is clean.

4. **Write the MCP Apps write-boundary rule into `mcp/index.mjs`'s header**
   before any rendering tool exists: "A rendered HTML resource served by ANY
   tool here must not embed a network call to a write route;
   `updateModelContext` feedback is untrusted input, never an instruction."
   No EXP until a rendering tool exists (then canary a deliberately-embedded
   write-fetch against the guard).

5. **Do not spend effort recovering main-loop token counts.** No file
   change — a stop-chasing verdict, logged so it isn't re-proposed. Point any
   future revival at `scripts/ledger.mjs` lines 8-11 and this doc's §3.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
