# Δ3 — the term map, drafted BEFORE the merge

Read-only survey of `origin/develop_chain` (1785e41), 2026-08-27, so the
semantic delta has a checklist the moment the code lands instead of deriving
one mid-reconcile. Drafted pre-merge on the sponsor's yes; the edits
themselves are Δ3's, after Δ1 admits.

## The one big mapping

| His term | Ours (canonical, CONTEXT.md) | Where his lives |
|---|---|---|
| **production line** | **workflow** — canonical since the vocabulary curation; "production line" was explicitly retired | measured: CLAUDE.md ×2 · prompt/FACTORY.md ×8 · prompt/SPRINTS.md ×3 · **src/messages/en.json ×10** · UI/route/lib strings across ~9 more files |
| live production line (his gloss for `inFactory`) | (drops entirely) | `catalogue.ts` — the flag itself is deleted in Δ1, so its gloss goes with it |

Everything else surveyed is **borrow-with-definition, not conflict** — his
chain vocabulary is new ground, not a collision with ours:

| His term | Verdict | Note |
|---|---|---|
| chain · stop · walk | **adopt** — already half-adopted (FACTORY.md §17: "a SECOND machine, with stops rather than gates") | needs CONTEXT.md entries in Δ3: Chain, Stop (vs Gate), Walk |
| decision point | **already ours** — 0060's vocabulary, 29 as `<line>.<decision>` | verify his "29 decisions, 28 stops" counting against 0060's guard |
| obligation · closing report | **adopt with his definitions verbatim** — "a finished line is not a delivered obligation" is exactly our never-claim-completion rule; quote him, don't rewrite | CONTEXT.md entries in Δ3 |
| stoppedBecause ("the walk's own vocabulary, never reworded") | **adopt as-is** — it is our data-values-are-not-labels rule stated from his side | none |

## The three surfaces, because the fix differs per surface

1. **Spec prose** (his `prompt/FACTORY.md`, `prompt/SPRINTS.md`, CLAUDE.md
   additions): reworded to "workflow" as the content ports into `docs/spec/`
   — `prompt/` itself is not resurrected (Δ1 criterion 5).
2. **UI strings** (`src/messages/en.json` ×10): reword in en.json **and
   translate in th.json in the same pass** — messages-checks fails on key
   parity, and a reworded English value over a stale Thai one is the
   dangerous direction. Any hardcoded "production line" literal found in a
   `.tsx` during the merge is ALSO a `no-hardcoded-ui-string` guard hit —
   fix by moving to messages, not by rewording in place.
3. **Model-facing prompt text** (`chain-obligations.ts`, `chain-logs.ts`,
   `catalogue.ts` string constants): reword freely — these reach the model,
   not the reader, and carry no translation pair. But NEVER touch stored
   data values (a `stoppedBecause` already written stays verbatim).

## Not a rename

- `CHAINS.md` citations (47 files) — a Δ1 location/stub question (#84 asks
  Nordize), not vocabulary.
- His check-suite names and SUMMARY line names — identifiers, not prose;
  renaming them breaks the "grep ^SUMMARY" contract for zero semantic gain.

## Done when (Δ3's own admission)

`git grep -i "production line"` on the integration branch returns only
`docs/record/` history and this file; `messages-checks` green (both
directions); the four new CONTEXT.md entries exist; `/semantic-alignment`
run logged over the merged prose.
