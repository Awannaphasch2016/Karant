# write-ops — the tracker seam, write half

The other half of the tracker seam ([read-ops.md](read-ops.md) holds reads and
the concept→label vocabulary). **Every operation here is reachable only from
intake step 6 — after the confirm gate has an itemised human OK.** An op never
decides; it executes a confirmed item.

**Only `intake` opens this file.** `frontier` and `render` are read-only, and
that is enforced by their never referencing it — `npm run seam-check` fails if
either does. Write-inability is structural, not a sentence in a procedure.

Concepts are spelled per the vocabulary table in `read-ops.md`; a migration
rewrites both files together.

## Operations — confirmed items only

### create_issue
The body file carries the AI-draft banner first; labels are the full shape
from `docs/agents/issue-labels.md`. **Exactly one owner-state — pick a branch,
never both:**

```bash
# (a) a genuine question is open — undecided, on the owner's desk
gh issue create --repo Nordize/karant --title "<title>" \
  --body-file <file> --label "<durable>" --label "proposal" \
  --label "needs-info" --label "<owner>-comment"

# (b) the direction is settled at filing
gh issue create --repo Nordize/karant --title "<title>" \
  --body-file <file> --label "<durable>" --label "proposal" \
  --label "<owner>-approve"
```

**This template previously emitted `needs-info` + `-comment` + `-approve`
together**, which the explicit-owner-state amendment forbids, and a session
following it produced a live violation (2026-08-13). Rule 6's "the proposer
self-approves at filing" is the two-person form and assumes a second dev
carrying the `-comment`; under the single-owner phase the two collapse into
the choice above.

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

## Why this file restates label strings

A seam has to spell the substrate's vocabulary somewhere or it cannot execute,
which makes these templates the likeliest thing in the skill to drift from
`docs/agents/issue-labels.md`. It has drifted once, and the drift produced a
real violation before anyone noticed. `npm run vocab-check` compares the
vocabulary table against the standard's inventory; the semantics still rest on
review.

### create_goal
A goal is a milestone: title, due date, acceptance in the description. Only
from a confirmed intake item with verdict **goal**:
```bash
gh api repos/Nordize/karant/milestones -f title="<name>" -f due_on="<YYYY-MM-DD>T23:59:59Z" -f description="<acceptance>"
```

### edit_goal
The ad-hoc change (a date moves, acceptance sharpens). After the gate; and
the lens's rule applies — **every goal change rechecks ALL goal lines**:
```bash
gh api -X PATCH repos/Nordize/karant/milestones/<number> -f due_on="<...>" 
```

### close_goal
Close reason is mandatory, spoken in the confirm (the milestone API has no
reason field, so it is recorded in the description's last line): **met** or
**dropped** — a dropped goal releases its chain's preemption claims, and
every remaining line is rechecked in the same act:
```bash
gh api -X PATCH repos/Nordize/karant/milestones/<number> -f state=closed
```

