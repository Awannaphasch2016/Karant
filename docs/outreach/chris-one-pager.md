<!-- DRAFT MARKER: banner below is the unapproved-AI-draft marker; the
     sponsor removes it on approval. Fill every [bracketed slot] before
     sending — the document is a template until they are filled. -->
<!-- PDF: open chris-one-pager.html (same folder) in a browser and print
     to PDF — it is laid out to render as one A4 page. -->

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

# Karant, for [Chris's domain]

*A one-page projection of Karant onto your work. Master document:
`karant-explainer.md`.*

## What it does, in three sentences

Karant holds your working documents — for you, [his document types, e.g.
"contracts, scopes of work, and meeting records"] — and answers questions
about them with one hard rule: **every answer resolves to a page, clause or
cell in a real file, or it names the file that is missing.** When the
documents are silent, it says so instead of improvising; when the document
that would answer was never uploaded, it tells you which file to go find.
It also runs multi-step workflows that price themselves before they spend
and stop at the points where a decision belongs to you.

## What you would do with it, in three steps

1. **Upload** a live [project/matter/engagement]'s documents. Common formats
   ingest free and without limit; scanned pages that need OCR are the only
   paid ingest step, gated and metered — on the measured reference corpus,
   gating cut per-project OCR from $5.51 to about $0.78.¹
2. **Ask** the questions you currently answer from memory — e.g.
   *"[one example question from Chris's world]"* — and get one of three
   states: a verbatim quote with a resolvable citation, an explicit
   "the documents do not address this", or the name of the missing file.
3. **Run a workflow** for a recurring piece of work and treat it as a
   conversation you can leave and return to — everything is persisted, and
   the machine waits at each human stop until you decide.

## What it will refuse to do — and why that is the point

- It never reports absence of a clause as absence of an obligation.
- A citation it cannot resolve against retrieved text is dropped, not shown
  (five distinct drop reasons, each recorded).²
- It cannot open its own gates: the human stops are enforced in the
  database, not in the prompt, and that is tested behaviourally.³
- It never quotes its own generated output as evidence.⁴
- It never claims generated work is correct, tested, or ready — every
  artifact carries a banner saying what was and was not done, with the
  wording pinned by an automated check.⁵
- Your data is isolated per organisation at the database row level —
  23 of 23 destructive isolation invariants passing on the last run⁶
  (our own tests; no third-party audit exists, and we say so).

## How to start

Bring one real [project/matter] — its documents and the three questions
about it you would least like to get wrong. [Sponsor's name] sets up an
organisation, you upload, and the first session is simply asking those three
questions and judging the three answers against the files you already know.

---

¹ Measured 2026-07-30: 78 OCR-needing pages/project after dedupe ≈ $0.78 vs
$5.51 ungated (`scripts/s0-text-layer.py`; `docs/spec/PHASE-1.md` §1).
² `src/lib/answer/cite.ts`; 18 automated checks.
³ Migration `0047`; `factory-checks`, rolled back every run.
⁴ Migration `0061`; `provenance-checks`, 16 behavioural checks.
⁵ `src/lib/ai/draft-banner.ts`, pinned by `npm run guards`.
⁶ `scripts/rls-test.mjs`, 23/23, run 2026-08-06.
