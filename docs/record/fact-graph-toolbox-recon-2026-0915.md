# Recon: rentable toolbox for the self-evolving fact graph — 2026-09-15

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

Sponsor smelled the rent point at the `facts` build: before growing our
projection, who already sells this capability? Capability first: **facts with
justifications, superseded-not-deleted, provenance drill-down, suspect
propagation** (Truth Maintenance, Doyle 1979).

## The landlord that matches almost exactly: Graphiti (getzep, Apache-2.0)

Their own words:
- *"When information changes, old facts are invalidated — not deleted. Query
  what's true now, or what was true at any point in time."*
- *"Every entity and relationship traces back to the episodes (raw data) that
  produced it."* — provenance = our Justification, edge windows
  (valid_at/invalid_at + learned-at/learned-invalid-at, i.e. BITEMPORAL) =
  our supersedes, episodes = our record rows.

This is the Doyle machine, productized. Also the SAME candidate the 2026-09-13
memory screen surfaced (and the confluence test failed on) — third independent
arrival at Zep/Graphiti, now from the facts direction rather than memory.

## The price, and it is not the license

- **Substrate rent**: requires a GRAPH DB — Neo4j 5.26+/FalkorDB/Neptune.
  That is a new standing service beside Postgres, the exact "graph-engine
  rent" #155 exists to price.
- **Ingestion rent**: entity/edge extraction is LLM-driven (SEMAPHORE_LIMIT
  for provider rate limits) — every fact costs model calls on the way IN, and
  extraction is a CONFABULATION SURFACE: the graph holds what a model read
  into the text, not what the row said.
- **The evidence-vs-retrieval line** (sponsor's own ruling, 09-14): graph
  output is admissible for RETRIEVAL, inadmissible as EVIDENCE. Our record is
  the evidence layer; Graphiti could only ever be a retrieval view over it.

## Verdict (screen)

**Do not rent for the evidence layer** — the record + in-row names + derived
projections already hold the load-bearing half, at zero standing cost, with
no extraction confabulation. **Re-price when the projection strains**: the
named tripwires are (a) `facts` needing multi-hop queries jsonl scans can't
serve, (b) cross-machine writers making in-row names insufficient, (c) the
Telegram Book needing live graph reads. At that point Graphiti is the leading
candidate BECAUSE its invalidation model matches ours — the transposition
would preserve the intervals.

**Borrow now, free**: (1) BITEMPORALITY — record when a fact became true AND
when we learned it; our rows have `at` vs `landed_at` already (claimed vs
stamped), extend the convention to supersessions (learned-invalid-at = the
seq of the superseding row — already implicit, make it explicit in `facts`
output). (2) Their edge-window vocabulary for the Book's provenance layer.

Related: #155 (graph-engine rent — this row is its first real pricing), #65,
Justification (CONTEXT.md), memory screen 2026-09-13.
