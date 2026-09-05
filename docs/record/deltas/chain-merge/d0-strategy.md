# Δ0 — the merge strategy, finalized 2026-08-28

Ruled by Anak across the Conceptual Diff sessions (the page:
https://claude.ai/code/artifact/b97ead73-66ab-44bc-8e31-08b29c0580e9 — Fig 4
process view, Fig 5 state view, both dependency-ordered, deliberately
dateless: an event may appear on any view; a deadline only where it is
computed).

## The rulings

1. **Scope-bounded merge.** Everything lands now EXCEPT UI style decisions:
   Δ1 runtime + Δ3 semantic + Δ4 database fully; Δ2 = his UI AS-IS
   (take-theirs, `// ui-restyle:#NN` markers), zero style decisions made or
   foreclosed.
2. **The style disagreement leaves the merge** — delegated as its own Change
   (issue-first per the minimal change-centric protocol, owner-verb
   `nordize-comment`), on a `ui-restyle` branch that is NOT CUT until the
   substrate admits and runs. Its evidence method is a walk-off (variant A =
   his UI live, variant B = his capabilities in Anak's frame), because the
   experiential merge type's decider is hands, not reading.
3. **Merge types govern resolution** (CONTEXT.md: Merge type): the twenty
   conflicts resolve by type — set/keyed/derived/sequence mechanically;
   ownership by re-lift; ontology by the Δ3 term map; stateful by
   verify-then-apply; the silent pair by verified-union canaries.
4. **Four stops, all Anak's**: S1 fragile-spot-check (four files now) · S2
   ADMIT on admit.sh's verdict lines · S3 the ui-restyle issue discussion ·
   S4 the walk-off ruling.
5. **Flatten between S2 and S3**: anak_dev fast-forwards to the admitted
   tip, factory_v2 and dsl delete (the chain is purely linear — measured),
   so ui-restyle is born at hop 2. The Gantt's hop-debt annotation resolves
   here, not silently.
6. **Escape hatch** (named in d1): no admit by Tue 10:00 BKK → abandon
   proto/chain-merge whole; demo walks develop_chain directly.

## Corrections the deep read forced (③b, recorded)

- Inngest is a SCHEDULER, not a worker — station code runs on Vercel;
  Inngest POSTs /api/inngest. The async-boundary edge stands, arrows
  reversed.
- The outbox is CAGE-AWARE: `chain_outbox_enqueue()` yields no pointer
  under agent claims — a caged agent cannot schedule itself past a human
  gate (0062, canaried both directions).
- The schema grip is wider than one FK: `runs.chain_id` (0062→0065,
  immutable) PLUS `runs.engine` and alters (0069).
- Chain lifecycle verbatim from 0065's CHECK: planning → running → blocked
  → done | failed | abandoned.
