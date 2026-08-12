# render — republish the 🧭 ground-truth view

Rebuilds the shared view from the live graph and republishes it **to the same
URL** — the page is found by its address and its 🧭 favicon, never hunted for.
Render runs last in any plan that wrote (the planner enforces the ordering).

The page is a projection: if it and the tracker's labels disagree, the labels
win. Render exists so that disagreement is measured in minutes, not days.

## Steps

1. **Read the live graph** — `read_open_issues` + `read_edges` via
   [tracker-ops.md](tracker-ops.md) — and the PALAD ledger for the traversal
   log.
2. **Rebuild the page**, preserving its section contract (readers navigate by
   these; do not rearrange):
   - header with the **as-of stamp** (this render's date), provenance
     (session + sponsor), and store line with the open-issue count;
   - the **labels-are-canonical** note;
   - **Objective graph** — the cluster table (blocked / awaiting / ready /
     dormant) with edge list and counts, plus the chokepoint line;
   - **Plan narrative** — carried forward from the previous render, amended
     only where this traversal changed the plan; the narrative is curated
     prose, not generated;
   - **Traversal log** — recent PALAD ledger rows, newest first;
   - the AI-draft footer.
3. **Republish** the rebuilt page to the ground-truth artifact —
   URL `https://claude.ai/code/artifact/ba107910-26bb-4ea9-95b6-80db65e0477d`,
   favicon 🧭, unchanged across renders.
   Done when: the published URL is identical to the previous one and the
   as-of stamp has advanced — hand both back.
