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

**Dogfood.** The work-graph tool is complete and accepted — planner, intake
with the sponsor confirm gate, frontier, render (spec #49, closed completed
2026-08-13; sweep spun out to #57). The phase now is using it on real work:
every genuine brain-dump through intake, frontier instead of memory each
morning, renders on demand. That usage is the evidence — the phase-2 wake-up
tripwire (#55) arms five conditions on it, and firing them is what brings
Nordize's backlog into the shared graph.

Governance is **single-owner mode** (ADR-0003): Anak owns every graph change;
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
| **Tooling choices** | Braintrust and Ragas for evaluation, Mixedbread for retrieval, Snyk for scanning, Devin Cloud alongside HumanLayer and Factory.ai in the agent bake-off. |

## What comes next

1. **Feed #55** — real dumps, frontier-over-memory mornings, honest reds if
   any silent drop or false duplicate ever appears.
2. **Work the desk down** — eleven undecided proposals wear explicit
   `needs-info + anak-comment`; each needs one owner verdict. #22 (~10 min)
   remains the best minutes-to-leverage trade on the board.
3. **Daily sync items** — #53's memory-tool call (client-data boundary);
   walk Nordize through `CONTEXT.md` and the A1–A4 amendments.
4. **Owner options, no urgency** — adopt #25 solo (releases #24 #46 #48 and
   runs the §5 migration); decide #57 (sweep) when its queue starts biting;
   the `-doing` participation verb is drafted and parked awaiting filing.

## Open questions

- **Partial acceptance.** "The changes are fine, the naming isn't" fits none
  of the three refusal routes. Likely the first thing a real refusal surfaces.
- **Nordize has not yet been a decider**, only a reader. Everything about
  multi-party acceptance — and the phase-2 wake-up itself — is designed and
  unproven until #55 fires and the first migrated item crosses his confirm.
- **Concurrency is re-opened, not solved.** The single-session assumption
  broke the day it was declared; two sessions have already written within an
  hour of each other. The graph's guards held both times; vocabulary and
  coordination machinery for it remain deliberately unbuilt.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
