# Routes — the operator's one door (ADR-0006 applied to the agent itself)

Anak, 2026-09-16: "if I say task A and you keep picking path A, B, C when
it can be done in just path A, there's a level where I have to debug all
the time. I don't want that." Selection determinism: one task-class, one
entry. Every act cites its route in its receipt; an act with no route is a
ROUTE GAP to file, never an improvisation. Enforcement grades, stated
honestly per row:

- **structural** — the wrong path is refused by code (poka-yoke)
- **evidential** — the route leaves a row/commit that audits the selection
- **habitual** — only convention holds it; the weakest grade, lift-candidates

| task-class | THE door | computation grade | enforcement |
|---|---|---|---|
| read/append the shared record | `scripts/record.mjs` (psql local · REST on a body) | point (code) | structural — direct SQL refused by grants; script refuses without creds |
| ask Anak a decision | `scripts/tg-ask.mjs` (CSW card) | point (code) + region (question wording) | evidential — card qid + answer row |
| notify Anak (no decision) | `scripts/tg-send.mjs` | point | evidential — delivery receipt |
| close a card | answer flow / `tg-close` | point | structural — closed cards refuse taps, rebuilt from record |
| claim/release queue items | `toc claim/release` | point | evidential — seq'd claim row |
| capture an absence | `scripts/gap.mjs` | point (capture), region (wording) | evidential — appended line printed back |
| verify a capability claim | an EXP file, gated by `scripts/exp-check.mjs` (refuses incomplete, exit 1, canaried) | profile-derived per part | structural since 2026-09-16 |
| state "it works" | ONLY from a filled Verdict with artifacts | — | habitual — backed by CLAUDE.md's never-claim-completion; lift = the validator above |
| ship code | edit → suite/`tsc` → commit+push → issue comment | point (checks) | evidential — commit hash + SUMMARY lines quoted |
| deliver to a seat (P'Top etc.) | request row with actor=recipient → render → send mirrored | region (content) | structural since g-cf6893 for the request check — NOT yet coded; today: evidential |
| secrets | Doppler only (`/doppler` skill rules) | point | structural — precheck proves absence; forbidden names fail env-check |
| Karant app data | PostgREST as signed-in user (never pg direct) | point | structural — RLS + no service key in src/ |
| spawn parallel work | Agent/Workflow tool with task id; "running" only with an id | region | evidential — task ids in receipts |

## Reach

The doors are wire-reachable beyond this session: `mcp/ops-server.mjs`
(stdio MCP, 6 tools — record read/append, ask, notify, gap, exp-check)
wraps the same CLIs, so a Codex/Cursor/body engine selects the same route
this table names. Every tool result opens with `[route: <script>]`. The
PRODUCT server (mcp/index.mjs) stays read-only by covenant — the operator
server is a separate entrypoint on purpose. Run under doppler; a tool
missing its credentials REFUSES with the variable name.

## The contract

1. **Receipts name the route.** "Done via `record.mjs` seq N" — so *which
   way* is never a mystery (the second half of Anak's complaint).
2. **A missing route is filed, not freelanced.** New task-class → add the
   row (or file the gap) BEFORE acting, so the table stays the map of how
   things are actually done.
3. **Habitual rows are debt.** Each names its lift. The register is judged
   by how few habitual rows remain, not how many rows exist.
4. **Computation grade is chosen from the output's shape** (point → code /
   frozen workflow; region → agentic with an oracle on the boundary) — see
   cn-11 + the determinism-profile discussion, 2026-09-16.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
