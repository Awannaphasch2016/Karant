# tracker-ops — the substrate seam

The one file that knows the tracker is GitHub. Every mode calls these named
operations; nothing outside this file runs `gh` or spells a label string.
A substrate migration (Linear, Asana, native GH dependencies) rewrites this
file and only this file.

**This slice ships read operations only. There is no write operation in this
file; the write set (`create_issue`, `comment`, `set_labels`) arrives with the
confirm gate in the next slice.** A mode asked to write states that and prints
its proposal instead.

## Read operations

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

## Vocabulary

Label semantics (durable vs ephemeral, person-verbs, the six rules) live in
`docs/agents/issue-labels.md` — read from there, never restate here. Status:
Proposed pending #25; treat every label this file touches as provisional.
