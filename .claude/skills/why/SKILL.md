---
name: why
description: "Trace why a fault that already happened was seeded, stayed invisible, and finally surfaced. Use when the user asks why something happened or how it got there; when a fault has bitten and cannot be re-run; when several incidents look like one class; or when deciding where a check would have had to sit."
---

# Why

Take one fault that already happened and work backwards from the moment it
became visible. The exposure moment is the **anchor**, not the answer — it is
the pin that makes the rest of the timeline addressable.

Three zones, and each answers a different question:

| Zone | The question |
|---|---|
| **Seeding** | what made the wrong thing the natural thing to do |
| **Latency** | what kept it invisible for exactly as long as it stayed invisible |
| **Trigger** | what finally broke the silence, and why that and not something earlier |

Collapsing them into "the cause was X" throws away most of what the record
holds. Latency is usually the richest and the most ignored: it describes the
system, not the fault.

This runs **blameless** — the unit of analysis is a condition, and a condition
is a property of the system that made a choice reasonable. Where an actor
appears, they appear as evidence of the condition.

## Steps

1. **Anchor on one fault.** One fault, one exposure moment. Several faults at
   once produce a survey, and a survey is where causal reasoning goes to die —
   run the skill again for the second one. Done when: the fault, the instant it
   surfaced, and the record that instant came from are all written down.

2. **Reconstruct the timeline from durable evidence.** Timestamps, commit
   SHAs, issue history, transcript lines, file mtimes — whatever the substrate
   actually kept. Every link in the chain either **cites** its evidence or is
   **marked as inference**; a chain is a narrative, and a narrative persuades
   whether or not it is true. Done when: the seeding instant, the latency span
   with its duration, and the trigger each carry a citation or a visible
   inference marker.

3. **Separate what was known then from what is known now.** State the
   knowledge available at the seeding instant on its own, before any hindsight
   enters. A cause that required knowing the future is not a cause; it is a
   wish. Done when: every condition is labelled *known then* or *known only
   now*, and the second kind is excluded from the chain.

4. **Test every candidate condition counterfactually.** For each: *had this
   been different, would the fault have been seeded — or would it have
   surfaced sooner?* This is what separates a cause from a co-occurrence, and
   it is the step that does the real work. Keep the plural: name every
   condition that survives, rather than electing one. Done when: each surviving
   condition has its counterfactual written out, and the discarded
   co-occurrences are listed with the test they failed.

5. **Look for the class.** Compare the surviving conditions against earlier
   analyses. Separate faults sharing one seeding condition are one design
   property with several symptoms — and that is invisible from inside any
   single incident, which is the whole reason to keep the analyses. Done when:
   the class is named with its other members, or the fault is stated as an
   instance-only with the analyses compared against.

6. **Locate where a detector would have to sit.** The latency zone answers
   this directly: whatever would have had to exist to shorten the span. Name
   the position, not the design — what would have to be watched, and at what
   moment. Done when: the position is named, or the finding is that no detector
   could have sat anywhere, which is itself the result.

7. **Deliver the report** through `explain-visually` (invoke): one page,
   the chain up front, **each fault's timeline drawn** — seeding instant,
   latency span with its duration, trigger — per `preferences/decision-briefs.md`,
   which makes narrative content a storyboard rather than prose. Every
   condition carries a page-scoped ID **and a name**, so a reply can say
   "the unbound-restatement one" instead of resolving a letter. Findings that
   contradict the subject's own documents are said on the page.

## What the output is, and is not

**It explains.** The deliverable is a chain, a class, and a position where a
check would have had to sit. Deciding what to build with that belongs to
whoever decides — an analysis that carries its own remedy bends toward the
remedy, and the bend is invisible from inside.

**It sees only faults that surfaced.** By construction there is no evidence
about the ones still dormant, and they are the larger population. Every report
states this, so a clean-looking chain is never read as coverage.

## Where this is not the tool

| The situation | Reach for |
|---|---|
| A runtime fault you can still reproduce | `/diagnosing-bugs` — it earns a red loop before theorising, and a reproducible fault deserves that instead of a reconstruction |
| Whether a design holds up against the stories it claims | `/scenario-test` — forward and hypothetical, where this is backward and evidential |
| What to do about the finding | whatever decides in this repo; this skill hands over a chain, not a plan |

The pairing with `/scenario-test` is a loop worth using: it finds gaps that
**might** fire, this explains one that **did**, and a seeding condition named
here becomes a scenario the next test walks.
