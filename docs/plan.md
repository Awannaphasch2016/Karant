# Plan

The narrative half of the shared view — current focus, decisions taken, and
what comes next. **Nothing can reconstruct this from the issue tracker**, which
is why it lives here rather than only in a rendered page: labels hold the
objective graph, and this file holds everything labels deliberately do not.

The objective half is not duplicated here. It is derived from the tracker on
demand; if this file and the tracker ever disagree about the state of an issue,
the tracker is right.

Updated at the close of any unit of work that changed the plan.

---

## Current focus

**work-graph v1 is complete** (2026-08-13). Planner, intake behind the sponsor
confirm gate, frontier, render — over three seam files hiding two substrates,
with `npm run seam-check` and `npm run vocab-check` guarding both and each
canaried. Spec #49 is closed; its final comment records what shipped, what
hardened after the close, and what is deliberately out.

A day of dogfooding found the defects that closing pass fixed: a seam claimed
by placement rather than substitution, a validator that could not fail in the
direction that mattered, an unnamed second substrate, and a cluster ladder
whose catch-all reported unclassifiable issues as idle. None of them was
visible from reading; all surfaced from use.

**The phase now is still dogfood** — every genuine brain-dump through intake,
frontier instead of memory, renders on demand. That usage is the evidence the
phase-2 wake-up tripwire (#55) consumes, and firing it is what brings Nordize's
backlog into the shared graph. **Next capability is #60**, decided and planned,
not started.

**The DSL stream moved from design to measurement** (2026-08-20). The v1 seed
lives on `anak_dev_dsl` @ `73590f9` — the `line()` builder, `compile()` held to
`v2-model.ts` by a live parity check (15/15, canaried), type canaries, and a
judgment-shape projection — and the #71 showcase runs DSL-driven at
`/solver-showcase`, with everything the org model cannot derive quarantined in
one labeled file. Dogfooding it measured four instance-layer gaps (multiplicity,
ordering, shape-per-ask, the 0056 interruption with no vocabulary), filed as
#73. What remains of #72 there: the step-0 guard rewrites, the import-boundary
guard, and the flip.

**The UI stream opened 2026-08-21** on `anak_dev_ui`: the product reorganised
around Company → Project → Workflow → Conversation — two-group sidebar, a
project workspace with three bands, a conversation route hydrated from
persisted rows, and one definition of "waiting on you". Plan at
`docs/ui-redesign/plan.html`. Checks are green; **no run has been walked in a
browser through the new route yet**, which is the next thing to do.

**One door, 2026-08-21 (ADR-0006).** Every operation now lives in a `Ctx`-taking
module with a bearer route under `/api/v1`; server actions are thin wrappers and
the `one-door` guard keeps them so. Lifted in one pass at Anak's decision. The
routes are typechecked, guard-green and fail closed over HTTP; none has yet been
driven end to end with a real token.

**Vocabulary curated and guarded by procedure, 2026-08-26** (`ee6d2a7` on
`anak_dev_ui`): `CONTEXT.md` at 105 terms with provenance markers
(borrowed/narrowed/coined), the organization layer (capability → process →
workflow; the five authority patterns) and agent-psychology sections;
**workflow** replaces *production line* everywhere rule-shaped (ADR-0007;
records left as written). `/semantic-alignment` (né semantic-refactor) is the maintaining procedure —
nine stations, Human Gate at confirm.

**First skill promotion exercised, 2026-08-26**: `/semantic-refactor` +
`/shelve` promoted from karant's `.claude/skills/` to `plugins/authoring` on
the personal `anak` marketplace (`Awannaphasch2016/claude-plugins` @
`d8b6847`), parameterised behind a per-repo contract file. Build done and
pushed; **unexercised end to end** — never installed, setup never run in a
clean repo, #47's "second dev without edits" open. #47 is now the tracking
place for plugin-installation problems. DSL gap 5 (authority has no field)
filed on #73 with the evolve branch chosen; #67 carries the prior-art library
and the two readability amendments.

**The lens grew its action layer, and the graph its first goal (2026-08-26/27).**
Move Board (constraint band · Horizon · spine/pool/ground, move verbs
DO/DRAFT/UNBLOCK/SPLIT/DELEGATE/ASK/FILE), the slack rule (goals are
milestones, read fresh; leverage rules while slack > buffer; preemption
queues, never deletes), and goals through the one door (fifth intake verdict,
create/edit/close_goal, hygiene validation). **G1 filed — the first
milestone**: demo Tue 2026-09-01 10:00 BKK — workflow chaining
(feature_development + documentation) + the new UI; optional ISO-factory
stretch, non-gating. The ops_log is LIVE (executive override #80, executed:
append-only by grants, canary caught the cage open and it was closed by
grants both roles); lens runs dual-write git + ops_log. Gap-5 authority-field
design POSTED on #73 — one verdict unblocks the whole DSL path, which is now
also G1's deadline chain.

Governance is **single-owner phase** (ADR-0003): Anak owns every graph change;
the daily sync is the Nordize channel until #55 fires.

## Decisions taken

| Decision | Substance |
|---|---|
| **Substrate: stay on GitHub** | Adopt native dependencies and one webhook ping (#54); four written migration triggers (ADR-0001); the seam (ADR-0002) keeps reopening cheap. |
| **The protocol and the work graph are decoupled** | The protocol names capabilities only; the work-graph spec lives in `docs/agents/issue-labels.md`; the tooling is execution layer. |
| **The shared view is pulled, not pushed** | Reconstructed when asked; any published page is a cache with an as-of stamp, never a source. Narrative half lives here, objective half in labels. |
| **The read path is the custodian of transitions** | ADR-0004. Reads validate shape (amendment A4); repairs route through the confirm gate; push machinery waits for evidence that pull-latency costs coordination. |
| **The standard runs amended A1–A4** | Triage-as-action, explicit owner-state (bare `proposal` is a violation), close-reason branch for dependents, validating reads. Adopted solo, reviewed at the daily sync. |
| **Governance in phases** | ADR-0003: single-owner now; two-human async when #55's five conditions hold; the wake-up procedure is pre-written in #55 itself. |
| **Consensus is per-unit configuration** | Who accepts and by what rule are agreed with the target before the outcome is known. Default: unanimous to accept. |
| **v1 completion is about output shape, not more operations** | Decided 2026-08-13. The remaining work toward "finished" runs through #60 (narrate the graph): issues are a storage normal form, atomising is lossy, and every list-shaped view makes the reader reassemble the problem. Under definition B — trustworthy in daily use — a delivered tool whose output shape defeats its purpose is defective, not incomplete. |
| **The label standard is adopted; #25 is closed** | 2026-08-13. It had been a stale record, not a live gate — the system was worked out privately, stabilised in use, and amended A1–A4 before the tracker caught up. `docs/agents/issue-labels.md` Status → Adopted; §5 migration run (5 unused labels deleted, `dev workflow` → `dev-workflow`, `blocked-by:25` garbage-collected). `Anak_audit` held — it is worn by #15/#16/#18 and deleting it strips data. #46 and #48 unblocked to the desk; #24 left open rather than closed on an agent's reading. |
| **Narrate is what the front door IS** | 2026-08-13, answering #60's open question. Not a fifth mode: intake, frontier, render and sweep become plumbing underneath a door you meet with a problem rather than a mode name. Restructures `/work-graph` — more than three files, so a written plan comes first per the working agreement. |
| **Index codes: declare all, then stop minting** | 2026-08-13, answering #61. Complete `CONTEXT.md` → Addressing so existing records stay decodable, and spell things out in new prose ("amendment 4", not `A4`). The declaration is a decoder for legacy usage, not a licence. Plus the missing rule: a page-scoped ID never enters a durable record. |
| **Three smaller calls** | 2026-08-13. `/ask-anak` per-person for now (#58) — good enough to settle while single-owner holds. Proposed edges appear **inline** on the confirm screen, one keystroke to reject (#59) — a separate opt-in section means nobody looks. Sweep stays **outside** v1 (#57) — #49 deferred it deliberately and pulling it in reopens a closed scope. |
| **Seams are defined by substitution, and there are three** | 2026-08-13. The tracker seam split by permission — `read-ops.md` (reads + the concept→label vocabulary, opened by every mode) and `write-ops.md` (opened by `intake` alone), so a read-only mode's write-inability is structural rather than asserted. `publish-ops.md` names a second substrate nobody had named: the publishing host. Procedures speak concepts; the seam translates, which is what makes ADR-0001's one-file migration promise true rather than aspirational. |
| **Documented checks become commands or the claim goes** | 2026-08-13. `npm run seam-check` (six patterns, three seam files) and `npm run vocab-check` (the seam's label spelling against the adopted standard's inventory). ADR-0002 had called an unrunnable grep "trusted"; ADR-0001's four migration triggers were prose nothing checked, now armed as tripwire #64. Every check canaried — and `vocab-check` failed its own first canary, going green on a planted defect because it read only backticked tokens and missed the `--label` templates where the original drift actually lived. |
| **Not-knowing is declared, never guessed** | 2026-08-13. The cluster ladder's `otherwise → Dormant` row absorbed every shape it could not classify and reported those issues as idle — contradicting the explicit-state amendment inside the same document, which says absence never carries state. The ladder now ends in `UNCLASSIFIED`, naming the *derivation's* missing row rather than inventing a state for the issue. `Dormant` is gone: under explicit state no open issue legitimately falls through. Its first live run immediately surfaced a real misclassification, and the fix — keying Undecided on `needs-info` + a person-comment rather than on `proposal` — came from that. Cost, accepted: introducing a state label now carries a required follow-up, teach the ladder. That coupling always existed and was simply silent. |
| **Relations are inferred at read time** | Sparse edges are the reason to narrate, not a blocker on it. §4 already names prose as the input inference runs on; the stored `blocked-by` set is only the confirmed subset. Narration generates candidates, #59's confirm gate ratchets them into storage — a human reading and nodding is cheaper edge supply than remembering to type labels. |
| **PALAD v1 is complete** | 2026-08-13. Judged against four conditions: text written and accepted ✓, contract validates ✓ (two full six-rule passes, isolation canaried each time), every fireable path fired ✓, layer durable — **partly**. Three criteria carried to v2 as #62 rather than left in the ledger: the protocol text is untracked while its ledger is committed (`7e0d300`, resolves with #27); the multi-decider rule has never fired because single-owner governance means no second decider exists (arms with #55); the partly-yes refusal split has never fired and cannot be scheduled. Closing on three-of-four with the fourth tracked beats holding v1 open on conditions gated outside the work. |
| **The subjective lens is a process, not a state** | 2026-08-26, reframing #48 on Anak's formulation: `plan.md = narrative(workgraph(objective).subjective)`. Priorities arrive as ARGUMENTS in the ask, the ordering is computed against a fresh read, nothing persists — no file, no label, no cache; a stale stored priority reads as a current one. `plan.md` stays the only durable trace of subjectivity (close-of-work cadence); the lens serves the mid-work cadence. Per-person lenses become real when #55 fires. Built as `/work-graph lens` the same day; `seam-check`'s read-only rule extended to cover it — the rule's file list was hard-coded and the new mode's write-inability was asserted, not checked, until the canary went red. |
| **The Override pattern, and its first instance** | 2026-08-26. An override is legal when recorded with four fields: decision · the rule it suspends, named · the reason (subjective admissible, stated as such) · the falsifier. Override count per rule measures law maturity; the goal is law that never needs overriding. First instance: #80 — ops_log, an append-only grant-gated record store on a THIRD Supabase project, built now by the owner's explicit decision against the maturity ladder's sequencing, double-build risk accepted and falsifier recorded. Interim: docs/record/lens-runs.md logs lens invocations in git until the table is live. |
| **Tooling choices** | Braintrust and Ragas for evaluation, Mixedbread for retrieval, Snyk for scanning, Devin Cloud alongside HumanLayer and Factory.ai in the agent bake-off. |

## What comes next

1. **Feed #55** — real dumps, frontier-over-memory mornings, honest reds if
   any silent drop or false duplicate ever appears. **Condition 4 (the veto,
   exercised in anger) is the only one that will not accrue by waiting**: the
   2026-08-13 batches went through wholesale, and a blanket OK is not a veto.
2. **Work the desk down** — thirteen undecided proposals wear explicit
   `needs-info + anak-comment`; each needs one owner verdict. #22 (~10 min)
   remains the best minutes-to-leverage trade on the board.
3. **Daily sync items** — #53's memory-tool call (client-data boundary);
   walk Nordize through `CONTEXT.md` and the A1–A4 amendments.
4. **Done 2026-08-13** — #25 adopted and closed, migration run, #46/#48
   unblocked. Still parked: the `-doing` participation verb, drafted and
   unfiled (a new person-verb needs a proposal). Still held: `Anak_audit`
   deletion, and the `needs-triage` label object at zero usage.
5. **New 2026-08-13 (afternoon)** — **#64**, the substrate-migration tripwire
   (ADR-0001's four triggers, armed rather than remembered). **#65**,
   doc-to-doc drift with no general detector: one source, many restatements,
   nothing binding them — the label case is now closed by `vocab-check`, but
   PALAD's `SKILL.md` → `BINDING.md` and `CONTEXT.md`'s glossary → skills are
   the same shape with no detector. Building it once serves all three.
6. **The v1 completion path (2026-08-13)** — #60, narrate the graph. This
   is where work toward v1 completion continues, per the decision above. One
   architectural question is open and carried as `needs-info`: a fifth mode
   beside intake/frontier/render/sweep, or the thing the front door is *for*,
   with those modes demoted to plumbing. The existing modes are all
   tracker-shaped; this one is problem-shaped, which is a different axis.
   Constraint that makes it safe: confidence is marked in the prose — a
   relation the graph does not store is rendered as a visible inference, never
   as fact. Both errors made reading this board on 2026-08-13 were narrative
   errors, not label errors.
7. **Also new (2026-08-13, morning)** — #58, an ask-the-owner channel: docs answer
   first, the owner is escalated to only for what the docs cannot cover, and
   the answer is written back so the next asker does not need him. #59, intake
   proposing candidate `blocked-by` edges into the confirm gate that already
   exists. Both wear the undecided-desk shape; each carries one genuine open
   question (naming/routing; rejection cost).

8. **New 2026-08-26** — exercise the promotion: install `authoring@anak`,
   run `/authoring:setup-anak-skills` in a clean repo, measure the always-on
   cost with `claude plugin details`, and log problems on #47. The DSL work
   next: the authority field (gap 5, evolve branch) before the
   workflow-mapping skill.
9. **New 2026-08-20** — **#73**, the DSL instance layer: four measured places a
   run pierces the declaration vocabulary. On the desk beside #71 and #72; the
   three are one stream (demo → v1 build → v2 boundary) and read best together.

## Open questions

- ~~**Partial acceptance.**~~ Answered 2026-08-13: it is a carving error, not
  a missing route. "The changes are fine, the naming isn't" means the work was
  always two units; it now routes to DECOMPOSED, the state that already exists
  for "this should have been more than one unit". No new state, one new
  transition. Still unfired — no real refusal has been partly a yes yet.
- **Nordize has not yet been a decider**, only a reader. Everything about
  multi-party acceptance — and the phase-2 wake-up itself — is designed and
  unproven until #55 fires and the first migrated item crosses his confirm.
- **Prose can contradict labels, and nothing detects it** (found 2026-08-13).
  A cold frontier read reported "#25 is waiting on Nordize" and recommended
  chasing him. The labels said no such thing — #25 wears `anak-approve` alone,
  and there are zero `nordize-*` labels on the board. The wait lived in body
  *prose*: #25's "Open for @Nordize" phase-2 language, repeated by #46 naming a
  `nordize-comment` that does not exist. §4 already rules on this ("if a
  rendering and the labels disagree, the labels are right"), and A4's validating
  reads check labels, not text — so the one contradiction that actually misled a
  reader is the one nothing looks at. Candidate sweep job; recorded on #25.
- **The graph is edge-starved, and that is a supply problem.** 7 stored edges
  across 32 open issues; 21 issues carry none. Every derived view — clusters,
  queues, leverage, and any goal-scoped "what do I need to finish X" — is
  computed from edges, so a sparse graph returns confident answers built on
  almost nothing. Nothing has ever *proposed* an edge; #59 is the fix at intake
  time, with graph-wide backfill left to #57.
- **Concurrency needs a sentence, not machinery** (reframed 2026-08-13). The
  single-session assumption broke the day it was declared and two sessions
  have written within an hour of each other; the graph's guards held both
  times. But the earlier reading — that the protocol lacked coordination
  machinery — was wrong twice over: those collisions came from two sessions
  sharing one checkout rather than working on branches, and file isolation is
  version control's job with merging out of scope. What is actually missing is
  the protocol saying so, the way it already declines cross-unit ordering by
  name. Concurrent writes to the shared tracker are the one part that does not
  dissolve, and they belong to the work graph's confirm gate.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

**The chain merge, admitted 2026-08-28** — Nordize's chain runtime
(`develop_chain`, ~20k lines) merged into `anak_dev_ui` by type-resolved
conflict passes, two re-lifts (v2-run, chains ops) keeping ADR-0006 intact;
11 admission gates green, tree flattened to two hops, `proto/chain-merge`
consumed. **The chain rehearsal, same night**: the first end-to-end chain
walk in the codebase's history (2-line chain on stage, $0.86, seven controls
held), 12 findings filed as #87 — headline: the cross-line handoff shows
zero trace at the deliverable level (F8). Trail 1 of tripwire #86 counted;
the G1 demo (Mon 2026-09-01) is trail 2. **2026-08-29**: the vocabulary
grew its meta-layer (visual algebra · maturity ladder · priming · the
planner front-door; all gated); tripwire machinery generalized (#88
promotion template, #89 render evaluation); #85 resolved by Nordize's
deep read — "nothing collides, open the PR" — and **PR #90 opened**
(`anak_dev_ui` → `anak_dev`) with the three folds; the generated
deliverable was installed in a sandbox and RUNS (type-layer build errors
notwithstanding); the client-requested UX consolidation brief filed as
#91, with the record correction that the merge's take-theirs displaced the
2026-08-21 two-group sidebar.
