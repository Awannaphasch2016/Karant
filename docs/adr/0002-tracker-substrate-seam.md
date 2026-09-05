# Substrate knowledge lives behind seams, not in procedures

Every part of the work-graph tooling reaches a substrate through named
operations in a seam file; nothing else runs a substrate command, names the
repository, spells a label, or knows how an edge is stored.

**Three seam files, two substrates** (as of 2026-08-13):

| Seam | Substrate | Opened by |
|---|---|---|
| `read-ops.md` | the tracker — reads, plus the concept→label vocabulary | every mode |
| `write-ops.md` | the tracker — writes | `intake` only |
| `publish-ops.md` | the publishing host — where a view lives | `render` |

The tracker seam is **split by permission**, so a read-only mode's inability
to write is structural rather than asserted: `frontier` and `render` never
open `write-ops.md`, and `seam-check` fails if either references it. Spec #49
required exactly this — *"proven structurally and by a refuse-canary, not
asserted"* — and while both halves shared one file, `frontier` was told it had
no path to the write half while being instructed to open the file containing
it.

`publish-ops.md` exists because the publishing host was a **second substrate
nobody had named**: the shared view's address sat inline in `render.md`, so
swapping hosts would have meant editing a procedure. This ADR governed the
tracker only, which is why that leak passed every check while genuinely being
one.

This is why ADR-0001's migration triggers are credible: a move to Linear,
Asana, or GitHub's native dependencies rewrites the two tracker seam files —
which live together and change together — and the procedures above them never
notice. Moving the shared view to another host rewrites `publish-ops.md` alone.

The boundaries are checked by **`npm run seam-check`** — six patterns, matching
the seam files only: tracker CLI invocation, repository coordinates in a
command, edge-storage encoding, label spelling, publish address, and a
read-only mode reaching the write half. **`npm run vocab-check`** binds the
seam's label spelling to the adopted standard's inventory, closing the drift
that produced a live violation.

Both were canaried on 2026-08-13, in every procedure file: a planted label
string, CLI call, publish address or `write-ops` reference turns `seam-check`
red and removing it turns it green. `vocab-check`'s first version went **green
on a planted defect** — it read only backticked tokens and missed the
`--label "…"` templates, meaning it would not have caught the bug it was
written for. The canary found that in one run; the general capability is
#65.

## Amended 2026-08-13 — the vocabulary half, lost and reclaimed the same day

This ADR originally claimed its grep covered "CLI-invocation **and
label-string** patterns", and called the check trusted while naming no command
and having none — it had been run once, by hand, on the day the seam was built.
A check nobody can run is remembered, not trusted, which is the failure
`CLAUDE.md` names under *Never claim completion*.

Run for the first time since, it went red: **four label strings sat outside the
seam**, two of them added that morning while fixing an unrelated defect in the
same file. The first response was to narrow the ADR — to say the boundary owns
only how the substrate is reached and how it encodes storage, and that state
vocabulary is necessarily shared because `frontier` cannot partition a graph
without naming states.

**That narrowing was honest about the code and quietly weakened ADR-0001.**
Run the substitution test on it: migrating to Linear would still have required
editing `frontier.md`. The promise had become "one file, plus a tail that grows
every time a procedure reasons about a new state."

So the vocabulary half was reclaimed instead, by the move the narrowing had
listed as merely ambitious: **`tracker-ops.md` now carries a concept→label
table, and procedures name concepts.** `frontier` partitions on *undecided*,
*settled* and *ready*; the seam alone knows those are spelled `needs-info`,
`<owner>-approve` and `ready-for-*`. A migration rewrites one column.

`npm run seam-check` verifies all four patterns and was canaried across every
procedure file: a planted label string or CLI call turns it red in each, and
removing it returns green.

**The general lesson, which cost a day to learn:** a boundary defined by
*where a component sits* cannot detect its own violation — `tracker-ops.md`
was still "the single component where substrate knowledge lives" while four
strings sat outside it. A boundary defined by *substitution* can, because the
test is a question about the other side rather than a fact about this one.
