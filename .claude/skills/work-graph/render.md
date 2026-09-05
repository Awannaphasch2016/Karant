# render — reconstruct the 🧭 shared view

Reconstructs the shared view from the records and republishes it **to the same
URL** — the page is found by its address and its 🧭 favicon, never hunted for.

**Render is how the view is reconstructed on demand.** When a plan that wrote
appends it, that is a courtesy which warms the cache — never a dependency.
Nothing may assume a render has happened: the view is authoritative because it
was reconstructed, not because some plan ran.

The page is a **cache**, not a store: if it and the records disagree, the
records win. Render exists so that asking is cheap, not so that the page can be
trusted between asks.

## Steps

1. **Read the records** — `read_open_issues` + `read_edges` via
   [read-ops.md](read-ops.md) for the objective half, `docs/plan.md` for
   the narrative half, and the PALAD ledger for the traversal log. Every half
   comes from a record; nothing comes from the previous page.
2. **Rebuild the page**, preserving its section contract (readers navigate by
   these; do not rearrange):
   - header with the **as-of stamp** (this render's date), provenance
     (session + sponsor), and store line with the open-issue count;
   - the **labels-are-canonical** note;
   - **Objective graph** — the cluster table with edge list and counts, plus
     the chokepoint line. Clusters and their precedence are `issue-labels.md`
     §4's to define, not this file's — read them from there so the two cannot
     drift. **An `UNCLASSIFIED` row is rendered whenever it is non-empty**: it
     means the derivation met a shape it has no row for, which is news, not a
     category;
   - **Plan narrative** — read from `docs/plan.md`, its durable home. **Never
     carried forward from the previous render**: a cache that sources its own
     next version is a store wearing a disguise, and the narrative would then
     exist nowhere else. If the plan changed, the change is written to that
     file first and rendered second;
   - **Traversal log** — recent PALAD ledger rows, newest first;
   - the AI-draft footer.
3. **Republish** the rebuilt page to the **shared view** via `publish_view` in
   [publish-ops.md](publish-ops.md), which holds its address and favicon —
   both unchanged across renders.
   Done when: the published URL is identical to the previous one and the
   as-of stamp has advanced — hand both back.
