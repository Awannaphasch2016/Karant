# Ladder run · 2026-09-01 · the first ladder-specialist pass

An analyst's record, not a builder's. No code changed; nothing below was
performed. Every proposal is marked **PROPOSAL** and waits at the sponsor's
gate. Rungs are the WF census's six: asked → skilled → delegated →
orchestrated → declared → registered (docs/reports/wf-body.html, WF-1).
Promotion is evidence-gated on stillness — a workflow re-run unchanged —
never on aspiration. Sources checked today: the ledgers under
`docs/record/`, `git log` on the procedure files themselves, the report
handle registry, and `docs/record/gaps.jsonl`.

---

## 1 · Rung judgements — what each workflow IS today

Judged against WF-2's six questions, from the files, not from the census's
claims. Where I disagree with the census (report WF, 2026-09-01) the
disagreement is stated with its evidence.

| Workflow | Census rung | Judged rung | Evidence, counted today |
|---|---|---|---|
| finding loop | declared | **declared on paper only** | `FINDING_LOOP` compiles; its sole consumer is `scripts/s14-dsl-org-checks.mts`, which checks compilation, not execution. No run trace names it. gaps.jsonl = 182 lines (162 at census — the loop runs daily *in substance*, unrecorded *as the line*) |
| the lens | skilled + half-orchestrated | skilled + half-orchestrated — **concur** | 37 `## run` headers in `lens-runs.md` (through run 32, 2026-09-01); `scripts/lens.sh` exists. Run evidence real. Stillness FAILS — see §4 |
| shelve | skilled | skilled — **but the census's evidence is wrong** | `shelve-runs.md`: ONE run entry (run 1, 2026-08-23; single commit `2afd741` ever). The census's "47 logged runs" equals `wc -l` of the file. See §3 |
| semantic-alignment | skilled | skilled | SKILL.md changed 08-27 (`e1e2791`), 08-28 (`3ee5d4c`), 08-29 (`39de032`), 08-31 (`17c95cd`) — four changes in the census's own week. See §3, §4 |
| report production | skilled + tooled | skilled + tooled — **concur** | Registry now ~19 handles (13 at census); six reports published 2026-09-01 alone (DO, OX, WF, MX, RD, CL) with the same tail. `build.sh` last changed 08-31 |
| work-graph sequence | skilled | skilled | `sequence.md` minted 08-30 (`bd349a5`), changed 08-31 (`67b1a36`) — not still |
| Changework landing | skilled | skilled | 4 delta records now under `docs/record/deltas/` (chain-merge, register-audit, spend-gate-c, workflow-vocabulary) — one more than the census's 3 |
| refactor | skilled | skilled — concur, one run | stillness unmeasurable at n=1 |
| gap-ledger closure sweep | delegated | delegated — **concur** | 2 gap-sweep entries in `agent-runs.jsonl`, same shape |
| unreported-work audit | skilled (a rule) | skilled — concur, method just changed | let it still |
| spike pattern | skilled-ish | asked-with-notes — one run is an event | |
| work-graph intake · frontier · render | skilled | skilled — concur | parent SKILL.md churned 08-26→08-31 |
| agent launch + record | tooled + registered-in-hooks | concur | promotion path is the signal layer, not this ladder |
| before-after · explain-visually · grilling etc. | skilled | skilled, and **ceiling = orchestrated** — concur | no binding human decision; not workflow-shaped in the Karant sense |

---

## 2 · PROPOSALS — at most three, each waiting at the sponsor's gate

### PROPOSAL 1 · finding loop — make the *declared* rung TRUE before anything climbs

- **From → to:** declared-on-paper → declared-and-executed. Not a climb — a
  repair of the rung already claimed. gaps.jsonl standing finding
  `g-20260901-2d6d15` names this exactly: "a declaration nothing runs is one
  rung above a diagram."
- **Stillness evidence:** `src/lib/dsl/our-loop.ts` unchanged since its one
  commit (`6cd1a7c`, 2026-08-31) — the declaration itself is still. The
  workflow it declares ran ~20 more times since the census (gaps.jsonl 162 →
  182 lines in one day), the most-exercised workflow in the house.
- **What it would pin:** nothing new — it makes the already-pinned dimension
  (WHO DECIDES, WHO ANSWERS) checkable against reality instead of only
  against itself.
- **Cheapest next artifact:** `gap.mjs` (the gap skill's writer) stamps each
  entry with the station and role that produced it (`perceive`/finder,
  `interpret`/classifier), and the report series is named in one line as the
  `what_it_means` sponsor gate. One field added to a JSONL line and one
  sentence in a skill — the first FINDING_LOOP run trace exists the same day.

### PROPOSAL 2 · gap-ledger closure sweep — delegated → skilled, armed on run 3

- **From → to:** delegated → skilled.
- **Stillness evidence:** two agent-lane runs, same shape both times
  (`docs/record/agent-runs.jsonl`, 2 gap-sweep entries). Two is below WF-2's
  three-run bar, so this proposal is CONDITIONAL: it arms when run 3 matches,
  and the condition is the tripwire pattern the house already uses.
- **What it would pin:** WHAT, in order — the stations get names. The two
  runs already agree on them; the skill file is transcription, not design.
- **Cheapest next artifact:** a SKILL.md under `.claude/skills/` written
  FROM the two agent transcripts (and refused if run 3 diverges). Rung 2 is
  a file; the cost is an afternoon and the risk is nil.

### PROPOSAL 3 · report production — skilled+tooled → orchestrated

- **From → to:** skilled + tooled → orchestrated (NOT declared — its human
  decision, "what the report says," is not a stable-shaped gate; the
  deterministic TAIL is what promotes).
- **Stillness evidence:** the tail — `build.sh <handle> "<title>"` → publish
  → append `report-handles.md` → update `reading-position.md` — ran six
  times on 2026-09-01 alone (DO, OX, WF, MX, RD, CL) in the same order, and
  the handle rule it follows has been fixed since the 08-31 scratchpad loss
  (recorded at the foot of `report-handles.md`). Caveat stated honestly:
  `build.sh` itself last changed 08-31, so the tooling has one day of
  stillness; the SHAPE has ~19 runs.
- **What it would pin:** WHEN and IN WHAT ORDER — the registry append and
  reading-position update stop being remembered steps (the registry's own
  header exists because a remembered step was once skipped).
- **Cheapest next artifact:** one orchestration script (or Workflow-tool
  definition) that runs the four tail steps and refuses on a handle already
  in the registry. It automates no judgement — the body is still written by
  hand — so nothing about the sponsor's gate moves.

---

## 3 · Rung-claim violations — workflows claiming what they do not hold

1. **FINDING_LOOP (known, re-confirmed today).** Declared, role-separated,
   independence-checked — and nothing executes it. Grep for consumers:
   `s14-dsl-org-checks.mts` only, which proves it *compiles*. Standing
   finding `g-20260901-2d6d15`.
2. **shelve's run evidence is a line count, not a run count.** The census
   credits shelve with "47 logged runs"; `docs/record/shelve-runs.md` is 47
   LINES long and holds exactly ONE run entry (run 1, 2026-08-23, the file's
   only commit). The census's "counted, not recalled" footer is therefore
   wrong for this row — it counted the wrong thing. shelve's "YES →
   declared" verdict rests on evidence that does not exist; at one logged
   run it fails WF-2 criteria 1 AND 6.
3. **semantic-alignment is marked "the strongest candidate" while failing
   the census's own stillness rule.** WF-2 criterion 5 names the
   disqualifier verbatim — "changed four times this week → too hot to
   freeze" — and `git log` on its SKILL.md shows exactly four changes in the
   week ending 08-31 (`e1e2791`, `3ee5d4c`, `39de032`, `17c95cd`).
4. **Minor count drift, not a violation:** the census's "13 published
   reports" is now ~19 registry handles; its "162 ledger lines" is now 182.
   Both grew honestly; recorded so the next census does not inherit stale
   numbers.

The lens's "36 logged runs" checks out (37 headers today, two postdating the
census) — that row's evidence is sound; only its stillness fails (§4).

---

## 4 · Anti-recommendations — workflows that should NOT climb, and why

- **semantic-alignment — do not declare.** The violation in §3.3. Its
  stations were "written for transcription," which makes declaring cheap —
  and cheapness is not the gate, stillness is. Revisit when the SKILL.md has
  a quiet week.
- **the lens — do not declare yet.** Runs are the most plentiful in the
  house (37, real), but `lens.md` changed six times between 08-27 and 08-31
  (`31a43b9`, `cc6dee0`, `e53c6d3`, `50c4e5b`, `e0f2de0`, `dd762da`).
  Declaring now bakes this week's churn into the expensive substrate — the
  exact scar WF-2's worry box carries. The half-orchestration (`lens.sh`)
  is its correct current ceiling.
- **shelve — do not declare, and do not promote on the census's say-so.**
  One logged run in nine days. Its SKILL.md is the *stillest* procedure file
  in the census (untouched since 08-23) — but stillness without recurrence
  is dormancy, not maturity. First honest step: run it again and log run 2.
- **Changework landing — do not declare until one declared line executes.**
  Four contracts now exist and the shape holds, but declaring it today
  creates a second FINDING_LOOP: a compiled contract nothing walks. It is
  the deepest candidate on the board (report AC's unclaimed position) —
  which is precisely why its declaration must not be the second paper one.
  Sequence: PROPOSAL 1 first, then this.
- **before-after · explain-visually · grilling — never past orchestrated.**
  Concur with the census: no binding human decision with a stable shape, so
  "declared" would pin a gate that does not exist.
- **spike pattern · refactor · unreported-work audit — no move.** One run,
  one run, and a method that changed between its two runs, respectively.

---

*⚠ AI draft · not run · not tested · not reviewed*
*Karant reads documents and proposes approaches. It cannot execute code.*
