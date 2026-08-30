# Change cut-v1-factory — contract

Per `docs/agents/changework.md`: branch + contract IS the Change.

## 1 · Intent

Anak, 2026-08-30: "Factory v1 is outdated. carry no value in the codebase.
I want to keep just v2." Plus the ruling that unblocked it: **there is no
production environment yet** — stage is the dev environment where everything
is deployed for testing, so no client has ever used the Factory. That answers
the one question the agent could not verify from this machine.

## 2 · Delta record

DELETED — the eight-gate Software Factory (V1):
- `src/lib/factory/v1-run.ts` (755 lines) — the run/gate engine
- `src/app/api/v1/factory/runs/…` — 5 of 7 bearer routes (create · advance ·
  send-back · go-back · brief)
- `src/app/(app)/factory/page.tsx` · `factory/[orgSlug]/page.tsx` ·
  `StartRunForm.tsx` · `[runId]/page.tsx` · `runs/[runId]/` (BriefEditor,
  GateCard, page) · `actions.ts` · `dispatch-actions.ts`
- `src/lib/api/openapi/factory.ts` — trimmed to the two surviving paths

KEPT, and this is the finding that shaped the cut — **two modules named `v1-*`
are NOT V1-only**:
- `v1-build.ts` — Factory V2 renders `BuildPanel` → `build-actions` →
  `v1-build.readBuild`; deleting it breaks V2's build log
- `v1-attach.ts` + `attach-actions.ts` — `factory-v2/FactoryV2.tsx` imports the
  attach action directly (caught by tsc, not by reading)
- their two bearer routes (`…/attachments`, `…/builds`) therefore stay, so the
  one-door rule still holds. The `/api/v1/factory/` prefix on them is now a
  MISNOMER; renaming belongs to the semantic-register sweep.

KEPT — not V1 at all, though it lives under the `/factory` route tree:
- `factory/[orgSlug]/chains/**` (the chain UI the Tuesday demo walks) and
  `factory/[orgSlug]/v2/**`

## 3 · Admission criteria + verdicts (run 2026-08-30 on the branch)

| criterion | verdict |
|---|---|
| `npx tsc --noEmit` | clean (0 errors) |
| `npm run build` | exit 0 — "✓ Compiled successfully in 72s" |
| `npm run guards` | SUMMARY guards 30/30 · 4 skipped (one-door: 19 actions, 56 modules behind routes) |
| `npm run messages-checks` | SUMMARY messages-checks 9/9 |
| `npm run thread-checks` | SUMMARY thread-checks 30/30 |
| `npm run gate-engine-checks` | SUMMARY gate-engine-checks 72/72 |
| `npm run chain-checks` (demo path) | SUMMARY chain-checks 39/39 |
| `npm run factory-checks` | SUMMARY 36/37 · 1 failed — **pre-existing**, verified by running the same suite on the parent branch with the identical failure ("runStation asks the gate BEFORE it calls the model — NO spend_gate CALL AT ALL"). Not caused by this Change; filed separately. |

## 4 · Landing decision

LANDED. Anak, 2026-08-30: "land it" — given after the guard-rail note below
was put to him with every gate green on the branch. Guard-rail note (CONTEXT.md: Goal, the stretch
guard): the Tuesday demo walks pages inside the `/factory` route tree and the
conversation view, so landing before the demo is a judgement about risk
appetite, not a formality. Every gate above is green on the branch.

## 5 · Continuation clause

What is NOT done here, deliberately, each with its address:
- **`thread.ts:259` still infers the machine from gate rows** — the inference
  migration `0069` replaced with `runs.engine`. With V1 gone no run can ever
  gain gate rows, so it now answers correctly by accident; the honest fix is a
  one-line move to `runs.engine`. Left out to keep this Change purely deletive.
- **`run_gates`, migration `0047`, and `clearance.ts`'s mirror of
  `run_gates_ins` remain** — the table keeps its rows and its cage; nothing
  writes it any more. Dropping schema is a separate decision.
- **`FACTORY.md §§1–16` still describe the deleted machine** — the rewrite is
  the semantic-register sweep's, together with the `v1-*` renames, the
  `/api/v1/factory/` path prefix, and the "production line" register.
- **The four non-software workflow types** (project_coordination ·
  customer_support · accounting_finance · sales_deal_closing) are untouched and
  still unexercised — `config.ts` says "nothing has run one yet". The workflow
  vocabulary is SHARED, not V1's: V2 writes `runs.workflow_row` too.
