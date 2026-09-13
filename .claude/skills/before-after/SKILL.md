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

## Load these first — a delta surface IS a decision surface

Before rendering anything, read both. They are on different shelves by design
(`preferences/` holds taste, a skill holds procedure — `docs/agents/storage.md`
§1) and they are **co-invoked**: every surface this skill produces is a thing a
person must answer, so their rules bind it.

- **[decision-briefs.md](../../../preferences/decision-briefs.md)** — the
  consent grammar. **One surface**; every choice pickable with its **default
  marked on the choice**, never implied in prose; **silence means NOTHING
  HAPPENS**, not "the default was taken"; an option **restates the sponsor's
  idea in the sponsor's terms**, because an option carrying the agent's
  interpretation launders misalignment into consent.
- **[report-handles.md](../../../preferences/report-handles.md)** — the
  address. A speakable handle per surface, `HANDLE-n` per item, registered in
  `docs/record/report-handles.md`, so the reader can answer by voice while
  three other numbered lists are in flight.

**Measured 2026-09-13: this skill referenced neither, and the `path` mode was
written the same day with no default, no silence rule, no handle and no
per-item veto — a decision surface with no way to consent to it.** The binding
is here so the assembly stops depending on whoever is holding the pen.

**And the depth rule below is a working-set rule.** A surface that does not fit
the reader's working set makes them scroll, lose the earlier row and re-read —
thrashing, in Denning's sense. Depth in proportion to blast radius is how the
surface stays inside the budget that lets a person actually decide.

## Modes — the invocation grammar

- **preview** `<change>` — pre-stop: ruling-grade, visual, chips PENDING
- **landed** — post-transition: the after-state checked against a command
- **path** `<destination>` — pre-FIRST-step: a projection across an ordered
  set of steps that have not happened yet. The only mode whose every cell is a
  PREDICTION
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

## The third moment: before the first step

`preview` and `landed` sandwich ONE stop. `path` sits before a sequence of
them, and it exists because the other three modes all take **a change that
exists** — a commit range, a staged diff, a proposal in prose. A route to a
destination is none of those. Its steps have not happened.

**So every cell in a path projection is a PREDICTION, and that is the whole
point.** A plan that says "then we add writing" cannot be wrong. A projection
that says "step 2 touches no repo files" can be, and you can see it. **The
mode converts the agent's claims into falsifiable statements** — the same move
as a reach declaration, aimed at the work instead of at retrieval.

`path` PROJECTS; `landed` SETTLES. Run `landed` after each step and compare it
to what `path` projected. **A projection nobody checked afterwards is a plan
with a table.** That pairing is the stop sandwich for multi-step work, and it
needs no new mode to close.

### What a path is, and when to refuse one

A path is a **Modulation path** (CONTEXT.md) — do not restate the entry, read
it. Its legality test is this mode's acceptance criterion, so the mode carries
one refusal the others do not have:

> **If a step's pitch cannot be written as a check, the step is not ready —
> and a path containing one is not renderable as a path.** Say which step,
> say what could not be expressed, and stop. Rendering it anyway produces a
> table that looks like verification and is not, which is the failure
> `/before-after` exists against.

### Depth scales by REVERSAL COST here, not by size

The blast-radius rule below still governs, with its measure swapped: a step
undone by deleting one credential earns a line; a step that puts a body in the
world earns the full treatment. **A large step that is trivially reversible is
cheap; a one-line step that cannot be undone is not.** Size is the wrong
measure for a route.

### The grammar: one row per step, these columns

| column | what it must carry |
|---|---|
| **true after** | the state, as something a person could confirm — not the activity |
| **the pitch** | the absolutes the step stands on. Named, or the step is not ready |
| **surfaces** | repo files · migrations · deployed product · containers · credentials · rows written · external state. **Enumerate all seven, including the zeros** — a zero is the most useful cell on the row |
| **the check** | the command, with its EXPECTED VALUE stated before it runs |
| **how you verify it without my tools** | **REQUIRED.** A command the reader can run or an observation they can make that does not route through the agent's claim. **A step with no such check is marked UNVERIFIABLE, and that is a finding, not an omission** |
| **reversal** | what undoes it, and what cannot be undone |

**The fifth column is the only one that is not the agent's word**, and it is
therefore the one to write first. Everything else on the row is a claim.

### And it ends where every decision surface ends

A projection is not information; it is **a thing to be consented to**. So the
rules loaded above apply to it without exception:

- the path carries a **handle**, and each step is addressable as `HANDLE-n`
- where a step has alternatives, **each is pickable with the default marked on
  the choice**, in the sponsor's own words
- **silence means nothing happens** — no step is taken because a projection was
  rendered and not objected to
- **per-step veto**: accepting a path is not accepting every step in it, and a
  path accepted to step 3 stops at step 3

### What the mode must say about itself

- **what it does not cover** — the surfaces outside the repo that no diff will
  show: a credential held by a machine nobody has inspected, a row that cannot
  be deleted, a body that exists in the world
- **which cells are inherited rather than measured** — a projected cell copied
  from a previous step's actual is stronger evidence than one reasoned from
  the code, and the reader should be able to tell them apart

## The first rule, because it is the one that fails silently

**Depth in proportion to blast radius.** A tool that always produces the
maximal page trains its reader to skip it, which kills the whole point.
Three depths, chosen by what the change touches — and say which was chosen
and why:

| Depth | When | Form |
|---|---|---|
| **inline** | `recap` only, small slice; or a `path` step reversed by deleting one thing | prose before → after in the reply |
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
