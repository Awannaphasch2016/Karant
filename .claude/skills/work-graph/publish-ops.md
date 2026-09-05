# publish-ops — the publishing seam

The one file that knows **where a rendered view is published and how**. Every
mode calls the named operation below; nothing outside this file spells a
publish target, an address, or a favicon.

This is a *second* seam, distinct from the tracker seam
([read-ops.md](read-ops.md) + [write-ops.md](write-ops.md)). They
hide different substrates:

| Seam | Substrate | Migration it keeps cheap |
|---|---|---|
| `read-ops.md` + `write-ops.md` | the issue tracker (GitHub today) | Linear, Asana, native GH dependencies |
| `publish-ops.md` | the publishing host (claude.ai artifacts today) | GitHub Pages, an S3 bucket, a wiki, a static site |

Naming the second substrate is the point. It had no seam and no migration
triggers until 2026-08-13, so it was invisible: the shared view's address sat
inline in a procedure, and swapping hosts would have meant editing `render.md`
directly. ADR-0002 governs the tracker only, which is why the leak passed
`seam-check` while genuinely being one.

## The published views

| View | Address | Favicon |
|---|---|---|
| **shared view** — the work graph's two halves, reconstructed on demand | `https://claude.ai/code/artifact/ba107910-26bb-4ea9-95b6-80db65e0477d` | 🧭 |
| **lens view** — ONE lens invocation as Eisenhower quadrants; a trace, not stored priority. Every render carries the invocation stamp, the lens sentence it was computed under, and the staleness banner — the banner is load-bearing, not decoration | `https://claude.ai/code/artifact/0d0a2c00-fa1e-415a-8966-a64df558b6be` | 🎯 |

The lens view's **title is "The Move Board"** (retitled 2026-08-26 with the
sponsor's acceptance of the move layer; "Priority Quadrants" described a
geometry the board no longer has — spine + pool + ground now). Axes fixed:
importance (y) is the spoken/inferred lens, urgency (x) is the graph; border
= whose move; chip = the move. Subjective and objective, one per axis, never
mixed.

The shared view's **title is "Work Graph — Shared View"**, pinned here with the
address and favicon. It said "Ground Truth" through renders 1–23, which
CONTEXT.md's Shared-view entry forbids (*the substrate is the ground truth,
not the page*); found by /semantic-refactor run 1 (2026-08-26), retitled on
the sponsor's ruling. A render reintroducing the old phrase is drift, not
style.

A view's address and favicon are **stable across every republish** — readers
find the page by its address and its icon, never by hunting. Changing either
is a migration, not an edit.

## Operations

### publish_view
Republish a rebuilt page to an existing view, keeping its address:

```
Artifact tool · file_path=<the rebuilt page> · url=<the view's address>
              · favicon=<the view's favicon>
```

The `url` argument is what makes it an update rather than a new page. Omitting
it mints a second address for the same view, which splits the readership
silently — the failure this operation exists to prevent.

Paste the returned URL and confirm it matches the table above; a republish
claimed without its output did not happen.

### On a host migration

Rewrite the address column and the operation's mechanics. Procedures name
views (*the shared view*), never addresses, so nothing above this file changes
— the same property ADR-0002 claims for the tracker.
