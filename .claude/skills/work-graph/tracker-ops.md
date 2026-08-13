# tracker-ops — the substrate seam

The one file that knows the tracker is GitHub. Every mode calls these named
operations; nothing outside this file runs `gh` or spells a label string.
A substrate migration (Linear, Asana, native GH dependencies) rewrites this
file and only this file.

Write operations exist below, and **every one of them is reachable only from
intake step 6 — after the confirm gate has an itemised human OK.** An op never
decides; it executes a confirmed item. A mode that has no confirmed item has
no business on this half of the file.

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

## Write operations — confirmed items only

### create_issue
The body file carries the AI-draft banner first; labels are the full shape
from `docs/agents/issue-labels.md` including the sponsor's own approve:
```bash
gh issue create --repo Nordize/karant --title "<title>" \
  --body-file <file> --label "<durable>" --label "proposal" \
  --label "needs-info" --label "<name>-comment" --label "<sponsor>-approve"
```
Paste the returned URL — a write claimed without its output did not happen.

### comment
Body file carries the banner first:
```bash
gh issue comment <N> --repo Nordize/karant --body-file <file>
```

### set_labels
Add and remove in the same breath where a state flip requires it (rule 3 of
the label standard):
```bash
gh issue edit <N> --repo Nordize/karant --add-label "<a>" --remove-label "<b>"
```

### close_issue
Close reason is mandatory — dependents branch on it (amendment A3):
```bash
gh issue close <N> --repo Nordize/karant --reason completed   # premise held
gh issue close <N> --repo Nordize/karant --reason "not planned"  # premise died
```
Ephemeral labels come off in the same act (rule 5).

An edge is written only when the confirm screen showed it as human-confirmed;
`blocked-by:<N>` on the blocked issue is how this substrate stores it.

## Vocabulary

Label semantics (durable vs ephemeral, person-verbs, the six rules) live in
`docs/agents/issue-labels.md` — read from there, never restate here. Status:
Proposed pending #25; treat every label this file touches as provisional.
