# read-ops — the tracker seam, read half

One of two files that know the tracker is GitHub. **Nothing here can change
anything**, and that is structural rather than promised: the write operations
live in a separate file ([write-ops.md](write-ops.md)) that a read-only mode
never opens. A mode holding only this file cannot write because it has nothing
to write with.

A substrate migration (Linear, Asana, native GH dependencies) rewrites this
file, `write-ops.md`, and nothing above them — verified by
`npm run seam-check`, per ADR-0002.

## The state vocabulary — concept → label

**Procedures name concepts. This table is the only place a concept becomes a
label string.** It sits in the read half because every mode needs it and only
one mode may write; a migration rewrites the right-hand column.

| Concept a procedure may name | Label on this substrate |
|---|---|
| **undecided** — on the owner's desk | `needs-info` + `<owner>-comment` |
| **settled** — direction decided | `<owner>-approve` |
| **ready for an agent** | `ready-for-agent` |
| **ready for a human** | `ready-for-human` |
| **blocked by issue N** | `blocked-by:N` |
| **terminal** — will not be actioned | `wontfix` |
| **topic** — what the issue is about | `bug` · `enhancement` · `question` · `proposal` · `dev-workflow` |

Semantics — which concepts may coexist, who may assert which — live in
`docs/agents/issue-labels.md`. This table is spelling only, and
`npm run vocab-check` verifies it against that standard.

## Operations

### read_goals
Every open milestone — the goal registry (name, due date, acceptance in the
description). Goals are mutable ad hoc; the lens reads them fresh each
invocation and computes task membership from the dependency closure (an
issue holds at most one milestone, so stored membership cannot express
overlap):
```bash
gh api repos/Nordize/karant/milestones --jq '.[] | {title, due_on, description, number}'
```
**`due_on` is DATE-ONLY** — measured on G1's creation (2026-08-27): a
timestamp of `T03:00:00Z` was coerced and even shifted the date a day early.
Write dates at `T12:00:00Z` to land the intended day; hour precision lives in
the description's first line, and slack uses it when present.

### read_open_issues
Every open issue with number, title, labels, updated-at:
```bash
gh issue list --repo Nordize/karant --state open --limit 100 \
  --json number,title,labels,updatedAt
```

### read_issue
One issue in full — body and comments included (dedupe evidence needs body
text, not titles):
```bash
gh issue view <N> --repo Nordize/karant --json number,title,body,labels,comments
```

### read_edges
The dependency edges. Edges are `blocked-by:N` labels on the *blocked* issue
(one label per blocker; the blocking direction is derived, not stored).
Extract from `read_open_issues` output: every label matching `blocked-by:(\d+)`
on issue M is an edge M ← N. An edge naming a closed or missing issue is
reported as stale, never silently followed.

## Status

Label semantics live in `docs/agents/issue-labels.md` — **Adopted**,
2026-08-13, #25 closed completed and its §5 migration run.

Split from a single `tracker-ops.md` on 2026-08-13. Spec #49 asked that a
read-only mode's write-inability be *"proven structurally and by a
refuse-canary, not asserted"*; while both halves shared one file, `frontier`
was told it had no path to the write half while being instructed to open the
file containing it. The split makes the sentence unnecessary.
