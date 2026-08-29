---
name: explain-visually
description: Generate a published HTML page of diagrams so a human can understand explained info visually. Use when the user asks to "explain visually", wants a diagram or explainer page for a concept, comparison, flow, or architecture, or wants to see an idea as a picture.
---

# Explain visually

Turn an explanation into a published page of diagrams the reader can absorb at
a glance. This skill is an orchestrator: it holds the sequence and the house
style. The diagramming and page-design knowledge lives in the referenced
skills — point at them, never restate them.

**Scope carve-out:** Karant's own C4 architecture documents are the one visual
job this skill does not do — those go through `preferences/diagrams.md` and
`tools/build-flow-doc.mjs` (mermaid). Everything else visual lands here.

## Sequence

1. **Load the know-how before writing any HTML.** Invoke `artifact-design`
   (the page) and `artifact-diagramming` (the figures) — or `dataviz` in place
   of the latter when the content is quantities rather than mechanisms. These
   are harness-provided; if one is unavailable in the current harness, say so
   and continue with the template below rather than improvising page rules.

2. **Check `preferences/README.md`** and apply every file covering this kind
   of work. Two are already implemented by the template — keep them intact:
   `html-encoding.md` (`<meta charset="utf-8">` on line 1) and `diagrams.md`
   (the Enlarge control: zoom at pointer, drag pan, `+`/`−`/`0`, Escape,
   button as a sibling of the figure, clone-not-move).

3. **Start from [templates/page-skeleton.html](templates/page-skeleton.html)**
   — tokens for both themes, typography, figure wrapper, and the Enlarge
   overlay, ready to fill. The house visual language, consistent across the
   whole series of pages:

   | Token | Means |
   |---|---|
   | `--palad` (indigo) | the user's concept / protocol / primary subject |
   | `--skill` (teal) | the counterpart system / execution / success |
   | `--warn` (amber) | tension, gap, missing, future, swappable |
   | `--red` | failure, retry, the red state |

   Serif display headings, system sans body, mono for code and skill names.

4. **Author the page.** **Write for a reader with no prior from any
   conversation** (the audience rule, relocated here from before-after
   2026-08-29 — this is the general home; page-producing skills inherit it):
   the page's own prose carries all the context it needs — session shorthand
   is banned, every label prefix or codename is defined where it first
   appears, and the subject is stated plainly before any figure. A page only
   its author's conversation can decode is not delivered.
   Lead with the verdict — the first block answers the
   question the user brought. Each section: kicker, heading, prose that earns
   the figure, then the figure. **One figure, one claim**, and the figcaption
   states that claim in a sentence. Draw every figure as hand-authored inline
   SVG per the loaded know-how; put explanatory sentences in captions, not
   inside drawings. **Evidence with a sequence gets a sequence diagram**
   (adopted 2026-08-27, the Authority Field page's Fig 3 is the reference
   instance): when the thing being shown is a trace of attempts — canaries
   driven red, probes, any prove-it story — draw it as lifelines (the prover
   on the left, each check as its own lifeline), time flowing down, solid
   arrows for acts and dashed returns quoting the check's output VERBATIM.
   The expectation is written on the arrow BEFORE its return lands, so the
   reader audits each inference at the moment it was made — the trace exists
   so a person can disagree with the APPROACH, not just accept the verdict.
   Trace in proportion to surprise: an attempt where expectation ≠
   observation always gets its full exchange; a canary that behaved exactly
   as scripted gets one line. And the trace audits itself: a boxed amber note
   names what the trace does NOT contain (the inert-canary class, the
   approaches never tried), because "audit the prover" has a ceiling and the
   page should say where it is. **Every reference to something off the page carries its
   address inline** — a URL for another published page or a tracker issue, a
   path for a file or a skill — and points into it where possible (which
   figure, which section). A page that cites several gathers them once at the
   foot, one line of description each; see
   `preferences/self-describing-references.md`. The footer keeps the AI-draft
   banner and names what is unverified. Before moving to Deliver, run the
   visual-algebra audit (the section below): every colored mark checked
   against the declared legend, named out loud with its class.

5. **Deliver.** Publish with the Artifact tool — pick a favicon emoji for the
   topic and keep it stable across redeploys of the same page — then open the
   URL with `"$BROWSER" <url>`. A page the user never sees is not delivered.

## Visual algebra — declare the encodings before drawing (every figure-bearing page)

Every page that uses any encoding has a **visual algebra** (CONTEXT.md), the
only question being declared or improvised. Three obligations, in order:

1. **Declare before drawing.** The page-level legend IS the algebra's
   published form: each meaning-class (defect · held control · reference
   truth · …) mapped to exactly one encoding, each encoding to exactly one
   class. Derive the classes from THIS page's claims, never from a stock
   palette's connotations.
2. **Draw only marks the algebra generates.** A mark whose meaning cannot be
   derived from the declared map is illegal, not merely unexplained — either
   the map grows a class or the mark changes encoding.
3. **Audit before publish** (conceptual concord applied to the legend
   contract): walk every colored mark, name the class the legend says it
   asserts, and check that against the label beside it. A held control in
   the defect color is the reference defect (the landed Chain Rehearsal
   page, 2026-08-28 — one defect family in two colors, H4 in red).

The legend names itself so the reader can hold it against the page: it
carries the line *"this page's visual algebra — every mark must balance
against this map; a mark that doesn't is a defect, report it against the
map."* A reported break is a failure case for improving this charter.

## Concord — dynamic visuals agree with their concept map and their math

A page must be in **concord**: agreement of parts, at two layers, audited in
this order. Layer 1 applies wherever a visual algebra exists — every
figure-bearing page, one-shot included; Layer 2 applies to pages that
RE-RENDER as facts change (the Move Board, a status register, any live
view), because that is where quantities drift.

**Layer 1 — conceptual concord: draw the concept map first.** Before
rendering, map the page's concepts and their semantic relations: which are
**defined-by** others (slack ← goal line + remaining work), which are the
**same concept re-displayed** (fuel = slack), which are a **rate or ordering
of** another (pace = slack over time; urgency = ordinal under the
constraint), and which are merely **adjacent**. The visual arrangement must
be ISOMORPHIC to that map: a derived concept looks derived from its sources;
the same concept never wears two encodings; two different concepts never
share one; and no layout relationship may claim a semantic relation the map
does not hold. A page can pass every numeric trace and still lie here — a
re-display framed as a free-standing instrument asserts a concept that does
not exist.

**Layer 2 — numeric concord: one computation, projections at scale.** The
values flow through the mapped structure: one fact model, derivations stated
once, every visual element — number, width, position, label, aria-text — a
named projection at a declared scale. The four invariants, each earned by a
caught defect (Move Board, 2026-08-26/27): **same head · same read · one
number · at scale**.

The map and the math are derived **ad hoc per page type**, never
centralized — what generalizes is the obligation to have them. When the
sponsor asks *"have you checked concord?"*, the audit is: reconstruct the
concept map this arrangement CLAIMS, check it against the real one, then
trace every element to the computation; whatever fails either check is the
defect. Escalation to a standalone skill is tripwire Nordize/karant#82:
armed, not owed.

## Evidence grammar — the claim chooses the notation

Generalizing the evidence-with-sequence rule (2026-08-27) via the merge-type
work (2026-08-28; terms in CONTEXT.md — Evidence grammar, Merge type,
Conceptual diff): **the notation a claim's verification natively speaks is a
property of the claim, not a stylistic choice** — ER for schema, state
diagrams for lifecycles, C4 for boundaries, sequence diagrams for prove-it
traces, a running prototype walk-off for experience, and **actor swimlanes
for future multi-actor coordination** (the coordination view — BPMN/RACI
tradition; adopted 2026-08-29, "Three Lanes to Monday" Fig 1 the founding
instance; its checks: every item has a lane, every wait names its waiter,
every gate its opener — a plan failing any is lying about being
executable. Sequence narrates the PAST; this narrates the intended). Two rules with teeth:
**detection chooses, never intuition** — cheap passes over the material say
which viewpoints fired, and only fired viewpoints earn a diagram (intuition
choosing viewpoints is the mislabeling danger one level up); and **when a gap
fires in more than one viewpoint, ALL fired viewpoints render** — each
grammar hides exactly what another shows (the chain-lifecycle instance: ER
alone read "one FK, low risk", state alone read "self-contained machine";
together, a new machine gripping runs). A proposed reading is labeled as one
and corrected by the code where the code disagrees — the Inngest
scheduler-not-worker correction is the reference instance.

Done when the opened link is in the user's hands, the page carries charset,
Enlarge, and the banner, and every figure makes exactly the one claim its
caption states.
