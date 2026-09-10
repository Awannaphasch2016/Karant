---
name: scenario-test
description: "Conceptually stress-test a built or designed thing against the scenarios it exists to solve, and deliver the findings as one visual HTML report. Use when the user asks to stress test an idea, check whether a design covers all its scenarios, or find the gaps in something just built; or after a build completes and coverage is the open question."
---

# Scenario test

Walk a subject — a skill, a protocol, an ontology, a design — through the
scenarios it claims to serve, and report where its own machinery carries the
story versus where improvisation starts. Improvisation is the finding: a
place where the subject has no answer of its own is a gap, whether or not
anything has broken yet.

This is a conceptual test. It runs on reading and reasoning, not execution —
it complements canaries and dry runs, never replaces them.

**When the gap has already fired, reach for `/why` instead** — it works
backwards from the moment a fault surfaced, through the conditions that kept
it invisible, to what seeded it. This skill is forward and hypothetical; that
one is backward and evidential, and a seeding condition it names comes back
here as a scenario to walk.

## Steps

1. **Pin the subject and its claims.** Collect what the subject says it
   solves: its requirements or goals list, its actors, its vocabulary (the
   project glossary, if one exists — walk scenarios in the subject's own
   terms, never in synonyms it avoids). The claims list is the yardstick;
   done when it is written down before any scenario is.

2. **Enumerate scenarios across the taxonomy.** One or more per cell, or an
   explicit n/a with its reason — coverage by taxonomy, not by vibes:
   - **happy path** — the scenario the subject was carved from;
   - **actor variants** — each distinct actor runs it, including agents;
   - **time and change** — something changes between two instants
     (a state flips, a view goes stale, an actor is away);
   - **failure and misuse** — someone does the wrong-but-plausible thing;
   - **boundary probes** — adjacent jobs the subject deliberately does NOT
     solve. The probe passes when the subject *says so* rather than
     improvising an answer — at least one probe is mandatory.
   Done when every cell has a scenario or a reasoned n/a.

3. **Walk each scenario beat by beat**, in the subject's vocabulary, and give
   it one verdict:
   - **covered** — every beat names its carrier (the term, mechanism, or rule
     that handles it). A covered verdict without named carriers is a mood,
     not a verdict.
   - **partial** — name what carries, and the exact beat where improvisation
     starts.
   - **uncovered** — the whole beat set is improvised.

4. **Harvest the gaps.** Each gets an address the moment it bites — in this
   repo, the report's handle plus a number (`FT-1`, per
   `preferences/report-handles.md`; register the handle before using it).
   NOT a bare letter: `G*n*` used to be this family's code and `G` now means
   a goal (CONTEXT.md → Addressing). Each finding also gets two or
   three candidate closes — *nothing decided*; the report feeds a discussion,
   it never resolves one. If several gaps share a shape, name the region: a
   region of missing vocabulary or machinery is a sharper finding than its
   instances.

5. **Deliver the report** through `explain-visually` (invoke): one page,
   verdict up front, **each scenario as a storyboard behind a grammar panel
   (per `preferences/decision-briefs.md` — stories are drawn, never
   narrated)**, and the gap agenda as a table. Give every finding its handle
   address so an answer can name one instead of describing it — the name still
   carries the meaning and the handle is only the address, so both appear
   together on first use — but do not print a reply protocol; how to phrase an
   answer never needs explaining. Findings
   that contradict the subject's own documents are
   said on the page, not smoothed over.
