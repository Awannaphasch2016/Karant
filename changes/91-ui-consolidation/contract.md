# Change 91-ui-consolidation — contract

The first contract written under `docs/agents/changework.md` (v0), covering
the `anak_dev_ui` → `anak_dev` landing of 2026-08-29. Retroactive in part:
the branch predates the Changework paradigm; this contract brings its
landing into it.

## 1 · Intent

Nordize/karant#91 (the client-requested UX consolidation brief, verbatim
there): reorganize the experience around **Company → Projects → Workflows →
Conversation** — projects as the center, work separated from configuration,
workflows as chat-like persistent places — plus everything `anak_dev_ui`
accumulated that `anak_dev` should hold: the chain-runtime merge (admitted
2026-08-28, gates 11-ok), the one-door re-lifts, the #85 folds, the
workspace redesign, the vocabulary/charter meta-layer.

## 2 · Delta record

- `src/components/SidebarNav.tsx` — the two-group shell (WORK / collapsed
  COMPANY SETTINGS); engine rooms out of the shell; old URLs keep answering
- `src/app/(app)/projects/[id]/` — the project workspace: Workflows bands,
  Documents, Ask, and the chains band with per-chain links
- `src/app/(app)/waiting/` + `src/lib/workflow/attention.ts` — one
  definition of "waiting on you"
- `src/lib/chains/ops.ts`, `src/app/api/v1/chains/*`, `api/chains/*` — the
  chain runtime behind the one door (merged from `develop_chain`, two
  re-lifts)
- `src/messages/en.json` / `th.json` — keys for all of the above, parity
  checked
- `CONTEXT.md`, `.claude/skills/*`, `docs/agents/*`, `preferences/*` — the
  meta-layer (glossary at ~130 terms; charters; Changework itself)
- `docs/record/deltas/chain-merge/` — the chain merge's own delta record

## 3 · Admission criteria + verdicts

Run at landing (2026-08-29, on the merged tree):

| criterion | command | verdict |
|---|---|---|
| translations parity | `npm run messages-checks` | SUMMARY messages-checks 9/9 |
| static guards | `npm run guards` | SUMMARY guards 30/30 · 4 skipped |
| production build | `npm run build` | exit 0, compiled clean |

(The chain merge inside this Change carried its own 11-gate admission on
2026-08-28 — `scripts/deltas/admit-report-2026-08-28.txt` (11 ok · 0 failed · 0 absent).)

## 4 · Landing decision

Anak, 2026-08-29: "work in anak_dev_ui should merge to anak_dev first —
the scope of work done in anak_dev_ui is what should be in anak_dev";
executed under the standing long-running delegation of the same day.
Nordize's review (invited on PR #90 before this paradigm) converts to
post-merge, contract-guided — see the comment on #91.

## 5 · Continuation clause

**To build on this Change** (what Nordize's agents merge or read):

- **The UI semantics that survive re-expression**: the Company → Projects →
  Workflows → Conversation hierarchy; work/configuration split in the
  shell; chains listed inside the project workspace; "waiting on you"
  derived, never stored (`attention.ts`); conversation views rebuilt from
  persisted rows (`thread.ts`). Design doc: `docs/ui-redesign/plan.html`.
  If the code is restyled, these semantics are the contract.
- **The chain runtime**: consume through the one door
  (`src/lib/chains/ops.ts` + `/api/v1/chains`); RLS decides everything;
  the walk stops at every decision.
- **Deliberately NOT decided**: visual styling of the chains entry.
  CORRECTION 2026-08-31: this clause named a `// ui-restyle:` seam at the
  `/chains` nav entry; that seam no longer exists in `src/` because the nav
  entry itself was removed by the two-group shell. The freedom it granted
  still stands — the presentation of the chains entry is his — but the
  pointer was stale, and a continuation clause exists to be READ, so it is
  corrected here rather than left to mislead. (#85's resolution.)
  the conversational workflow surface's final form (a UI walk-off is in
  progress; #91 carries the direction).
- **Known defects riding along, filed not fixed**: Nordize/karant#87
  (F1 spend under-count, F8 cross-line handoff — the quality spine of
  G1.1 fixes them next).

## 6 · Proposed check — `contract-pointers-resolve` (candidate, NOT built)

**Status: a proposal only.** Nothing implements this. It is written here
rather than in `scripts/guards/` because the defect it addresses is a property
of contracts, and because the guards suite is owned elsewhere this hour.

### The defect it exists against

§5 above pointed at a `// ui-restyle:` code seam that no longer existed in
`src/` — the nav entry carrying it was removed by the two-group shell. The
pointer was corrected in place on 2026-08-31, but **nothing found it**: it was
found by a person re-reading the clause. That is the whole problem. A
continuation clause exists **to be read by someone who was not here**, and it
is the one kind of writing whose reader has no way to tell a live pointer from
a dead one. It fails in the flattering direction — the clause still reads as
authoritative — and it fails silently, because a `.md` file is not compiled,
not linted, and not in any suite's scope.

Nothing in this repository checks it. `guards` reads `src/`, `scripts/`,
`supabase/` and the message dictionaries; `changes/` is scanned by no suite at
all.

### What it would assert

For every `changes/*/contract.md`, take §5 and assert that **every pointer it
names resolves against the tree in the same commit**. Classified by shape, on
backticked tokens only:

| shape | example | assertion |
|---|---|---|
| repo-relative path | `` `src/lib/chains/ops.ts` `` | the file or directory exists |
| route prefix | `` `/api/v1/chains` `` | a directory exists under `src/app` matching the segments |
| code seam marker | `` `// ui-restyle:` `` | at least one occurrence under `src/` |
| migration id | `` `0069` `` | exactly one `supabase/migrations/0069_*.sql` |
| issue ref | `Nordize/karant#87` | **out of scope** — guards must run with no network |

**Backticked tokens only, and a closed grammar.** A heuristic over prose has
exactly two failure modes and both kill the rule: it misses pointers (silent —
the defect it was built for) or it fires on ordinary sentences (and gets
switched off within a week). Anything not matching a row above is ignored,
loudly enough to be counted in the report so a growing "unclassified" count is
visible.

### Three findings that must be settled before it is written

1. **The two existing contracts do not share a pointer grammar.**
   `changes/cut-v1-factory/contract.md` §5 uses bare basenames — `thread.ts`,
   `clearance.ts`, `config.ts` — and `FACTORY.md §§1–16`. A guard demanding
   repo-relative paths fails that contract on its first run, on writing style
   rather than on staleness. Either the guard resolves a unique basename and
   **fails on ambiguity**, or the grammar is tightened and both contracts are
   migrated in the same change. The second is better; it is not free.

2. **A line number is an unverifiable pointer and should not be written.**
   That same clause says `thread.ts:259`. Any edit above line 259 moves it,
   and nothing can tell a moved line from a deleted one — so the guard can
   check that the file exists and can never check that the clause still points
   at the right thing. **A continuation clause should name a symbol or a seam,
   never a line.** This is the rule; the guard is only what enforces the half
   of it that is mechanical.

3. **A pointer that is documented as dead must pass.** §5's `CORRECTION
   2026-08-31` paragraph deliberately names the `// ui-restyle:` seam in order
   to record that it is gone. Flagging it would punish the correct behaviour.
   Rule: **a pointer inside a paragraph whose first word is `CORRECTION` is
   exempt** — the staleness is already recorded, which is the outcome the guard
   wanted.

### Its canary is already in git

Per CLAUDE.md, *a check that cannot fail is not a check*. This one has an
unusually good canary and it costs nothing to run: check out this contract at
its pre-2026-08-31 revision and the rule must go **red** on the `// ui-restyle:`
seam; check out `HEAD` and it must go green. Measured today by hand, which is
the evidence that the assertion is well-formed and not merely plausible:

```
src/lib/chains/ops.ts          OK
src/lib/workflow/attention.ts  OK
src/lib/workflow/thread.ts     OK
docs/ui-redesign/plan.html     OK
src/app/api/v1/chains          OK
// ui-restyle:  (in src/)      0 hits — the one dead pointer, and the one
                               the CORRECTION paragraph already exempts
```

So the rule passes on the corrected tree and would have caught the stale
clause. That is the shape a guard has to have before it is worth adding, and
it is why this is a proposal with evidence rather than a wish.
