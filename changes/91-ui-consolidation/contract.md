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
