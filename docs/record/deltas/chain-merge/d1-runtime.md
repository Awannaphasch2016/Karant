# Δ1 — Runtime: Nordize's chain runtime lands, one-door intact

First delta of the chain-merge decomposition (the first #78 Change-Delta
trial). GO given 2026-08-27 (ops_log id 14). Source: `origin/develop_chain`
at `1785e41` (PR #76 — 111 files, 12 migrations, 20,873 lines). Target: an
ephemeral `proto/chain-merge` branch; **`anak_dev_ui` is not touched until
all four deltas admit**, then fast-forwards.

## Admission criteria — written before any conflict is resolved

A criterion is a command and its expected line, never a reading:

1. `npm run build` — zero errors.
2. **His five chain suites, executed for the first time on this side** —
   each prints `SUMMARY <name> <p>/<t>` with `failed = 0`. The counts are
   RECORDED from the run, not copied from his docs.
3. `npm run guards` — green, including `one-door` over the re-lifted
   actions and both banner pins.
4. **DSL parity**: `inFactory` gone from `src/lib/dsl/` (core, canary, the
   ten lines) to match his deletion in `v2-model.ts`; the 0060
   decision-vocabulary guard green; `canary.ts` still compiles with its
   `@ts-expect-error` canaries biting.
5. No `prompt/` resurrection in the merged tree. `CHAINS.md` (cited by 20+
   of his files, absent from his tree) either located via the Nordize ask
   or explicitly stubbed with a pointer — never silently dropped.
6. `npm run verify` — the whole ladder (thai + zip + ingest + guards +
   typecheck + build + bundle).

**Not in Δ1:** any `db:push` (Δ4 gates that), any prose/vocabulary
reconciliation beyond what compiles (Δ3), any UI re-skin (Δ2 — his chains
UI ships as-is for G1).

## Sequencing note — the live-suite dependency

His check suites likely read the live stage schema; `run_chains` (0065) and
siblings 0062–0073 may not be applied there. So Δ1 runs in two passes:
**pass A** (static: build, guards, parity — no database) admits first;
**pass B** (his five suites) runs after Δ4's verify-then-apply clears the
schema. A suite that fails on a missing table is a Δ4 finding, not a Δ1
failure — recorded as such, not retried blind.

## The twenty conflicts, by handling class

From the measured dry-run (merge-base `1ddee81`, aborted after counting):

**Mechanical (~15)** — union or side-wins by the blast-radius map; resolved
without ceremony, listed in the merge commit body.

**The fragile five**, each with its named resolution:

| File | Resolution |
|---|---|
| `src/app/(app)/factory-v2/actions.ts` | **RE-LIFT, not merge**: his +345 lines extend the 725-line thick action I deleted (−1607) under ADR-0006. His logic moves into the one-door modules (`src/lib/factory/*`), the action stays a thin `// one-door:` wrapper. The `one-door` guard is the referee |
| `CLAUDE.md` | Ours wins structurally; his additions enter as new rows (run_chains migrations, chain suites) in OUR voice. Full prose reconciliation ("production lines" → workflow vocabulary) is Δ3 — here only what keeps guards honest |
| `prompt/` | Not resurrected. His references to it are re-pointed or flagged; the CHAINS.md question rides the parallel Nordize ask |
| `src/lib/usage/ledger.ts` | The invariant survives: ledger.ts stays THE ONLY writer of `usage_ledger`. His chain metering call-sites route through it; any second write path is a defect, not a merge choice |
| `middleware.ts` | The single `api/v1` exclusion stays single. His new routes are checked to fail closed themselves — build every route as though the middleware check did not exist |

**The silent pair** — no conflict markers, breaks anyway:

- `v2-model.ts`: he deleted `inFactory`; our `dsl/core.ts` still carries it
  → parity breaks silently. Fix inside Δ1 (criterion 4).
- `scripts/guards.mjs`: both sides added rules; git unions text, not
  intent. After merge, one rule from EACH side is broken on purpose and
  watched go red — the guard-canary rule applied to the guards themselves.

## Escape hatch

`proto/chain-merge` is ephemeral by branch policy: if the deltas cannot all
admit before G1 (Tue 10:00 BKK, slack 2.65d at GO), the branch is abandoned
whole and the demo falls back to walking his runtime on `develop_chain`
directly — degraded (no one-door, our UI absent) but honest. The fallback is
named now so failing later is a decision already made, not a scramble.
