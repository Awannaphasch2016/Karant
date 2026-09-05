<!-- DRAFT MARKER: the banner below marks this as an unapproved AI draft.
     The sponsor removes it when he approves the document for sending.
     Nothing else in the file depends on it. -->

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

# What Karant is, and how it is used — with a real example

## The problem

A software house delivering to government clients holds hundreds of contract
documents per project — terms of reference, MOUs, meeting minutes, amendment
letters, acceptance records. Somewhere in that pile is the clause that says
what you are actually obliged to deliver, by when, and under what penalty.
When a person answers an obligation question from memory, or when an AI tool
answers it confidently from nothing, and the answer is wrong, the cost is not
an inconvenience — it is a missed deliverable, a penalty clause invoked, real
money. The dangerous failure is not the wrong answer that looks wrong. It is
the fluent answer with no document behind it.

## What Karant is

Karant is workflow-runtime infrastructure for human-in-the-loop workflow
creation.¹ It holds an organisation's delivery documents, answers questions
about them, and runs multi-step document and code workflows — with the rule
that gives the product its character: **every answer resolves to a page,
clause or cell in a real file — or names the file that is missing.** That
behaviour is not a feature of the product. It is the product.

## Three states, never two

Most retrieval systems have two outcomes: an answer, or "no results". Karant
has three, and the third is the one that matters. A coverage check runs
*before* retrieval — because a system that searches first and checks second
will always find a reason to answer.

- **Answered** — the documents state it. The answer carries a verbatim quote
  and an anchor that resolves to a specific place in a specific file.
- **Silent** — relevant documents are indexed and they do not address the
  question. Karant says so instead of improvising.
- **Absent** — the document that would answer was never uploaded. Karant
  names the missing file.

*The following three exchanges are illustrative — invented to show the shape
of each state, not transcripts of real sessions:*

> **Q:** "What is the penalty rate for late delivery on this project?"
> **A (Answered):** the clause quoted verbatim from the contract, with a
> citation resolving to the page it appears on.

> **Q:** "Does the contract require on-site support after acceptance?"
> **A (Silent):** "The indexed contract and acceptance documents do not
> address post-acceptance on-site support." No guessed obligation.

> **Q:** "What were the conditions agreed at the March steering meeting?"
> **A (Absent):** "No minutes for that meeting are in the corpus. The file
> that would answer this is missing." — naming what to go find, rather than
> reconstructing a meeting from adjacent documents.

Behind the Answered state there is a second discipline: every citation the
model produces is re-checked against the text actually retrieved, and a
citation that cannot be resolved is **dropped, not rendered** — there are
five distinct drop reasons, each recorded.² What this guarantees is precise
and worth stating precisely: a rendered citation resolves to retrieved text.
Whether the sentence it supports is *true* remains a human judgement, and
Karant does not claim otherwise.

## The real example: one request, two workflows, $0.86

On 28 August 2026 a rehearsal chain ran end to end on the live system.³ One
written request produced a plan of two connected workflows. Before anything
was spent, the machine priced the whole chain — a cost floor and ceiling, and
the six points where it would stop for a human decision. Then it ran: it
extracted its obligations as verbatim quotes from the request (an obligation
it cannot quote is dropped, not paraphrased), worked station by station, and
**stopped at each decision point and refused to continue until a person
answered**. One of those stops held for seven hours while the person was
away; the run resumed cleanly when they returned. Total metered cost, read
from the usage ledger rather than estimated: **$0.86**.

The honest caveats, which are part of the example rather than fine print:
what the chain produced are drafts. Where Karant ran a build, the delivered
folder says exactly that and claims no outcome — a build that exits 0 is not
evidence the software is correct or that the request was met. Nothing is
tested, nothing is reviewed, until a person tests and reviews it. Every
generated document carries a banner saying so, and that banner's wording is
pinned by an automated check so it cannot quietly drift.⁴

## Day to day

Using Karant is three habits, not a training course. **Upload** the project's
documents; free formats ingest without limit, and the paid steps (OCR on
pages that measurably lack a text layer) are gated and metered — on the
measured corpus, gating cut a project's OCR cost from $5.51 to about $0.78.⁵
**Ask**, and get one of the three states. **Run workflows as conversations**:
a workflow is a place, not a session — every station, decision and file is
persisted in the database, so you can close the tab, come back tomorrow,
and find the whole thread rebuilt exactly as it was, with the machine either
finished or waiting at a stop that only you can open.

## What Karant refuses to do

This section is the differentiator, so it is written without apology.

- **It will not answer past its documents.** Absence of a clause is never
  reported as absence of an obligation — the spec names that as the worst
  output the product can produce.
- **It will not render a citation it cannot resolve.** Dropped, not shown.
- **It will not open its own gates.** The stops in a workflow are enforced in
  the database, not in the prompt: no agent, under any claim, can open a
  gate. That is tested behaviourally — a real senior, junior, agent and
  stranger each try, on every run of the suite.⁶
- **It will not quote its own output as evidence.** A Karant-generated
  document, re-uploaded, is never citable.⁷
- **It will not claim its code works.** It has no way to know, and says so on
  every artifact it hands over.
- **It will not spend silently.** Paid steps are priced before they run and
  metered to a ledger; the chain above was priced before it started.
- **One tenant cannot see another.** Isolation is enforced in the database
  row by row, verified by 23 destructive invariants — 23 of 23 passing on the
  last run.⁸ (Those are our own tests, run by us; no third-party audit
  exists, and we say that too.)

## Where it is going

*Direction, not commitment.* The near-term work is making the workflow line
itself easier to shape — letting a team describe its own review rituals and
delivery processes as lines with explicit human stops — and closing known
open questions the team states plainly today, such as in-country data
residency, which Karant does not solve yet. None of this is promised to a
date, and none of it changes the contract above: answers resolve to files,
and the machine does not open its own gates.

---

**Sources**

1. Identity statement, `CONTEXT.md` (sponsor's phrasing, 2026-08-29).
2. `src/lib/answer/cite.ts`; 18 automated checks (`cite-checks`).
3. Rehearsal chain `9d6fab48`, run 2026-08-28; cost read from `usage_ledger`
   (`src/lib/usage/ledger.ts` is its only writer, idempotency-keyed).
4. `src/lib/ai/draft-banner.ts`, pinned character-for-character by
   `npm run guards`.
5. Measured 2026-07-30 on the reference corpus: 78 OCR-needing pages per
   project after dedupe ≈ $0.78, vs $5.51 ungated (`scripts/s0-text-layer.py`,
   recorded in `docs/spec/PHASE-1.md` §1).
6. Migration `0047` (`run_gates`); behavioural suite `factory-checks`,
   rolled back every run.
7. Migration `0061`; behavioural suite `provenance-checks` (16 checks).
8. `scripts/rls-test.mjs`, 23/23 invariants, run 2026-08-06 against a live
   database with the policy layer engaged.
