---
name: before-after
description: Show a change as before → after so a human can rule on it — scope (what moved), why (the ruling that drove it), how (the mechanism, in the change's own grammar). Use when the user asks to see a change before committing, wants the blast radius of a diff or proposal, or says "show me before and after". One door per intent — /explain-visually is for a CONCEPT; this is for a CHANGE.
---

# Before / after

A **delta surface** (CONTEXT.md: Decision surface) — the interface for the
change-review decision. Input: a change — a commit range, a staged diff, a
branch pair, or a proposal still in prose. Output: before → after at the
depth the change earns, ending in the rulings it needs (accept · keep ·
investigate — or nothing, when the change is information not a question).

This skill is an **orchestrator: it names its children and owns sequencing;
it restates none of them** (the #83 leaf rule). The rendering know-how lives
in `explain-visually` (the Concord section, the evidence-grammar section);
the classification lives in `CONTEXT.md` (Merge type, Evidence grammar,
Conceptual diff).

## Modes — the invocation grammar

- **preview** `<change>` — pre-stop: ruling-grade, visual, chips PENDING
- **landed** — post-transition: the after-state checked against a command
- **recap** — what hit the branch since the user's last confirmed screen;
  the bare-invocation default, announced as such

## The two canonical moments (the stop sandwich)

`preview` and `landed` are the primary pair, serving a STOP (CONTEXT.md: Decision surface — a delta
surface feeding a consent gate or verdict ledger):
- **pre-stop** — "show me the change I am about to accept": ruling-grade,
  usually figure or track-walk depth, every unverified chip PENDING. The
  Track Walk + Conceptual Diff before S1 are the reference instances.
- **post-transition** — "show me the world became what the ruling promised":
  the after-state CHECKED AGAINST A COMMAND (Fig 5 vs `npm run family` is
  the instance), chips now spoken.
The secondary use is the landing recap ("what hit my branch") — typically
inline. **A bare invocation defaults to the landing recap since the user's
last confirmed screen, and must SAY so** — the default is overridable by any
range, branch pair, or proposal.

## The first rule, because it is the one that fails silently

**Depth in proportion to blast radius.** A tool that always produces the
maximal page trains its reader to skip it, which kills the whole point.
Three depths, chosen by what the change touches — and say which was chosen
and why:

| Depth | When | Form |
|---|---|---|
| **inline** | `recap` only, small slice | prose before → after in the reply |
| **page** | any `preview` or `landed` — THE FLOOR for the primary pair (sponsor ruling 2026-08-28: a surface that ends in a human decision meets the human visually) | a published page: verdict block · one figure per fired viewpoint · the decision block with its chips |
| **track walk** | many files, several concepts, several rulings | the full page: territory → conceptual diff → evidence clusters → the racing line |

Proportionality lives INSIDE the pages (one figure vs the full walk), never
below the visual floor when a ruling is being asked.

## The walk

1. **Measure, never eyeball** — files, lines, concepts touched, invariants
   grazed. The counts choose the depth; quote them.
2. **Type the change — the FULL pass, never a shortlist.** Walk EVERY
   viewpoint and write a verdict for each: **fired**, or **quiet with its
   one-line reason** — the roster, all of it, every run:
   ER · state · C4/boundary · sequence · class · communication/ontology ·
   experiential · stateful(world) · spend. A viewpoint omitted is
   indistinguishable from a viewpoint considered; a written "quiet,
   because…" is auditable (the intake drop-list's rule, applied here).
   The types name what the raw diff CANNOT show — a stateful change has no
   markers; an ontology change is invisible to git. Only fired viewpoints
   earn a rendering, and ALL fired viewpoints get one.
   *Why this station is armored: the first preview eyeballed "stateful +
   spend" and missed that SEQUENCE and STATE had fired — caught by the
   sponsor, 2026-08-28, on the tool's second day of life.*
3. **Render before → after in the change's own grammar** — per
   `explain-visually`'s evidence-grammar section, under its visual-algebra
   law (declare the encodings, draw only from them, audit before publish). Scope (what moved) · why
   (the ruling or intent that drove it — quote it) · how (the mechanism).
   Two inheritances, explicit: every page OPENS with a **blast-radius
   territory figure** — touched vs the untouched mass, so safety reads as
   REACH, never as promise (the Track Walk's Fig 1 is the instance); and
   **every fired viewpoint renders, one figure each** — the completeness
   rule (a gap firing in two viewpoints shows both; each grammar hides what
   another shows; E2 is the instance). A light page may fuse territory and
   a lone viewpoint into one figure with zoned legends; it may never drop
   a fired viewpoint.
   A proposed reading is labeled as one; nothing renders as verified that
   has not run (pending chips stay pending until a command speaks).
4. **End at the decision** — name the rulings this change needs and from
   whom, or state plainly that it needs none. A delta surface that does not
   end in its decision is a report, and reports were not the request.

**The cold-reader rule, the change-specific half** (sponsor, 2026-08-28 —
the landed Chain Rehearsal page opened with "the word was given, the walk
ran", legible only to someone who was in the room). The GENERAL half —
assume no prior, define labels at first use, state the subject before any
figure — lives in `explain-visually`'s authoring step (relocated
2026-08-29, when a coverage hole was found: the rule bound only this
skill's pages). What stays here is what only a delta surface owes:
a before → X → after page must STATE THE X — who did what, to what, when,
at what cost — in plain language before any figure; and the decision block
names the **comment surface**: which topics are settled, and which ones
the reader's judgment is invited on — "no ruling owed" without that list
reads as "nothing for you here", which shuts out the reader the page
exists for.

## Not this skill's job

- Explaining a concept with no change in hand → `/explain-visually`.
- Deciding what the change SHOULD be → the change's own process (a Change
  issue, a delta doc, a discussion).
- C4 architecture documents → `preferences/diagrams.md` + the flow-doc
  pipeline (the standing carve-out).

Done when the reader can say what moved, why, and how — at a cost
proportional to the change — and the decision the change needed has been
put to its owner, or shown to be none.
