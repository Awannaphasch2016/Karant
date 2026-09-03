# UI consolidation (#91) — state and remaining plan, 2026-09-01

> ⚠ AI draft · not run · not tested · not reviewed
> Karant reads documents and proposes approaches. It cannot execute code.

A dated record: what of issue #91 ("Company → Projects → Workflows →
Conversation, over the merged nav") already exists, what this branch adds,
and what remains — with why each remaining item is NOT done here. Written
because #91 still wears `needs-triage` while most of its scope landed in a
Change, and the gap between the open issue and the landed code is exactly
the kind of thing that gets re-derived otherwise.

## 1 · What already landed (do not rebuild)

The Change `changes/91-ui-consolidation/contract.md` landed `anak_dev_ui` →
`anak_dev` at merge `2893aaa` (2026-08-29), admitted with
`SUMMARY messages-checks 9/9`, `SUMMARY guards 30/30 · 4 skipped`, build
exit 0 — see the contract's §3. It carries the bulk of the brief:

- **Two-group sidebar** (`src/components/SidebarNav.tsx`): WORK
  (Projects · Waiting · Ask) over a collapsed COMPANY SETTINGS group —
  the brief's §2 work/configuration split. Engine rooms (`/factory`,
  `/factory-v2`, `/chains`, `/agents`, `/upload`, `/asks`) are out of the
  shell; every old URL keeps answering; their pages light the PROJECTS
  entry via the `CLAIMED` regex.
- **Project workspace** (`src/app/(app)/projects/[id]/`): Workflows ·
  Documents · Ask tabs, attention bands, chains band with per-chain links —
  the brief's §1.
- **Conversation view** (`projects/[id]/workflows/[runId]`): thread rebuilt
  from persisted rows (`src/lib/workflow/thread.ts`), workflow rail,
  ask/decision turns — the brief's §§3–4.
- **One "waiting on you"** (`/waiting` + `src/lib/workflow/attention.ts`),
  derived, never stored.

## 2 · What this branch adds (the lowest-risk slice)

One thing: a **shared hierarchy trail**, `src/components/Breadcrumbs.tsx`,
wired into the two workspace pages.

- The project page previously drew its own inline `<nav>`; the conversation
  page folded the project link into its `<h1>`. Two renderings of the same
  ancestry idea; now one component draws both, and the conversation page
  shows the full Projects › project › workflow trail.
- No new message keys (`workspace.breadcrumbAria`, `nav.projects` reused),
  no sidebar edits, no route moves, no data-shape changes. Presentational
  only; RLS and every server-side check are untouched.

`SidebarNav.tsx` is deliberately untouched: a parallel Change is adding a
route whose nav link will land as a one-line addition, and the existing
`WORK_NAV` / `SETTINGS_NAV` arrays already make that a clean merge.

## 3 · What remains, and why not here

1. **Moving engine-room routes under `/projects/[id]`** — the `CLAIMED`
   comment in `SidebarNav.tsx` names this as #91's remaining structural
   step (`/factory-v2/[runId]`, `/chains/*` et al. becoming project-scoped
   URLs). Not done here: it is a URL-surface change touching redirects,
   org-in-the-URL decisions (CHAINS.md §14 put chains under
   `/factory/[orgSlug]` because the org has to be in the URL), and every
   deep link in docs and MCP prompts. It needs its own plan and a ruling,
   not a conservative slice.
2. **The `/chains` visual styling seam** — explicitly reserved for Nordize
   per #85 and the contract's continuation clause ("deliberately NOT
   decided"). Touching it here would overturn a written delegation.
3. **The conversational workflow surface's final form** — a UI walk-off is
   in progress per the contract; #91 carries the direction, the walk-off
   makes the ruling. Building ahead of it would pre-empt the decider
   (hands, not reading — #85's method section).
4. **Demonstrability polish / browser walk** — the workspace has "never yet
   walked in a browser" (#91's own status read). A walk is evidence work,
   not code, and belongs with the walk-off above.

## 4 · Suggested sequencing for the remainder

Route relocation (item 1) behind the walk-off (item 3), because the walk-off
may change which screens exist to relocate; the styling seam (item 2) stays
Nordize's whenever they take it. Each as its own Change with its own
contract per `docs/agents/changework.md`.
