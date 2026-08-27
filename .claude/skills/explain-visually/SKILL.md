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

4. **Author the page.** Lead with the verdict — the first block answers the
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
   banner and names what is unverified.

5. **Deliver.** Publish with the Artifact tool — pick a favicon emoji for the
   topic and keep it stable across redeploys of the same page — then open the
   URL with `"$BROWSER" <url>`. A page the user never sees is not delivered.

## Dynamic visuals declare their coordination formula

A page that RE-RENDERS as facts change (the Move Board, a status register, any
live view — one-shot explanation pages are exempt) derives, before rendering,
its own **visual coordination formula**: one fact model, the derivations
stated once, and every visual element — number, width, position, label,
aria-text — a named projection of it at a declared scale. The formula is the
page's own, ad hoc per page type; what this rule generalizes is the
obligation to have one, never the formula itself. Audit against the four
invariants, each earned by a caught defect (Move Board, 2026-08-26/27):
**same head** (a band and its head line agree) · **same read** (no element
keeps a private cadence) · **one number** (one computation, N displays) ·
**at scale** (drawn geometry is a display of the number, at a stated scale).
When the sponsor asks *"have you checked the visual coordination formula?"*,
this audit — trace every element to the formula; whatever fails to trace is
the defect — is what the words mean. Escalation to a standalone skill is
tripwire Nordize/karant#82: armed, not owed.

Done when the opened link is in the user's hands, the page carries charset,
Enlarge, and the banner, and every figure makes exactly the one claim its
caption states.
