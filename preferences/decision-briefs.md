# Decision briefs

Applies to every page produced to get a decision out of a human — a grilling
round, a PALAD gate brief, a confirm screen rendered as HTML, any "answer these
and we proceed" artifact.

---

## The rule

**A decision brief is a single surface.** Everything needed to decide lives on
the page, and everything about one question lives in one block:

- each question carries its **full set of pickable choices**, the **default
  marked on the choice itself** (not implied in prose), the reasoning, and —
  when a figure earns its place — the figure *inside the same block*;
- a question that needs no figure says why in its own block, so the reader
  never scrolls elsewhere to decide;
- the page states **what silence means** — and since 2026-08-31 the answer is
  **nothing happens**, not "the default is taken". That is the only reply-side
  fact worth printing, because it is a commitment the reader cannot infer.
  **Do not print instructions on how to phrase a reply.** The reader is not
  learning an interface; any phrasing is understood, and a box explaining how
  to type reads as hand-holding. One line inline, never a panel;

  **SILENCE IS NOT CONSENT, AND THE OLD RULE MADE PARTIAL ANSWERS IMPOSSIBLE.**
  Until 2026-08-31 a brief said an unanswered item took its marked choice. The
  sponsor then reported the trap from inside it: *"at first I was trying to
  answer just some of CO-N, but not answering meant taking the default answer
  you propose, so I didn't send you the partial response."* A rule meant to
  remove friction had imposed a **batch constraint** — he could not answer three
  of seven without silently accepting the other four, so he answered none.

  The rule conflated two states that are not the same fact:

  | state | means | what the agent does |
  |---|---|---|
  | **unanswered** | he has not reached it | nothing. It stays open, indefinitely |
  | **defaulted** | he reached it and is content with the marked choice | act on the default |

  So a brief now says: *answer any subset; anything you do not mention stays
  open and I will not act on it. Say "take the defaults" — for the page or for
  named items — when you want the marked choices acted on.* Defaulting becomes
  **an act**, which is what it always claimed to be.

  The durable form of this is an interface where each item is answered
  separately and an unpressed control is visibly distinct from a submitted one;
  in text, the wording above carries it. The marked recommendation stays, and
  stays a commitment — what changes is that it no longer fires by omission;
- chat carries only the link, a one-line status of what changed since the last
  publish, and the reply format. Nothing decision-relevant lives only in chat.

## Why

Splitting the decision surface defeats the reason for going visual. Observed
2026-08-09, twice in one session, building `/work-graph`'s grill round 1:

1. First pass: questions and recommendations as a wall of chat text *plus* a
   page duplicating part of it — two surfaces, neither complete.
2. Second pass: an answer sheet at the top of the page with the reasoning
   figures stranded in sections below — choices in one place, the evidence for
   choosing in another.

Both times the reader had to shuttle between surfaces, holding one in memory
while reading the other — worse than either surface alone. Named by the user:
"separating question answer and visual explanation defeats the purpose of
using visual to help human ingest info efficiently."

## The brief is a contract, not a plan

**A brief that asks for approval of work presents requirements + acceptance
criteria; implementation stays opaque.** Per unit of work: one requirement
sentence (what capability exists after it), falsifiable acceptance criteria
with their evidence named, and the line "implementation: agent's discretion,
within the constraints". No file lists, no step sequences, no mechanism baked
into a check ("grep file X" → "structural proof of the agent's choosing").

- **Constraints are the exception, and they earn their place.** An
  implementation-shaped item stays in the contract only if breaking it changes
  something the human cares about *beyond this build* (a seam that keeps a
  migration cheap, a write boundary that protects a shared tracker). Each
  constraint states its "why you care".
- **Opaque implementation, transparent evidence.** The gate still shows what
  the thing *did* — transcripts, command output, canaries watched going red —
  never "trust me". The human doesn't read the code; they read the behavior.
- **The interruption rule this buys:** the agent stops the human only when an
  approved criterion turns out unmeetable, or when a fork appears where human
  preference matters. Implementation questions are never a legal interruption.
- This makes falsifiability load-bearing: the contract is the only shared
  surface, so a criterion that cannot fail leaves the human approving nothing.

Stated by the user 2026-08-09, reviewing the /work-graph stop-1 brief: the
agent shouldn't commit to implementation the human won't read anyway —
"expose things that matter to human to human when need human." The brief was
restructured the same day: file lists deleted, two mechanism-baked checks
rewritten, seams relabeled as constraints with their why.

## Stories are storyboarded

**Any scenario or narrative on a generated page is drawn, never narrated.**
State appears as cards wearing their real labels, actors as marked circles,
the story as numbered beats flowing left to right, with the **carrier** named
at every beat the system handles and a red dashed box at the exact moment
improvisation starts. Prose that forces the reader to stage the state in
their head is the same failure as a split decision surface — the reader is
missing the image the author had.

- **A page that uses a visual grammar opens with a grammar panel** — one
  figure defining every mark used on the page — so it reads with zero prior
  context. The grammar panel is the legend rule generalized: from "what do
  colors mean" to "what does every mark mean."
- **The failure family now has a name: split-surface** — content required to
  understand or decide living on a different surface than the one the reader
  is on. Three observed instances, all 2026-08: decision content split
  between chat and page (grill round 1); choices split from their reasoning
  figures (same page, second pass); scenario stories narrated verbally while
  the graph state they described lived only in the reader's head
  (scenario-test run №2, regenerated as storyboards on request).
- Scope guard: this rule covers narrative/scenario content. Criteria tables,
  scoreboards, and agendas stay structured text — drawing a table is
  decoration, not information.

## Orient, then define, then ask

A block that asks a human to decide is read in three passes, and it must
supply all three or the reader supplies the missing one by guessing:

1. **Situation** — *what is this about?* The topic, the discussion or finding
   that produced this question, and what turns on the answer. Two or three
   sentences, before any definition. Without it the reader is handed a
   glossary for a book whose title they were never told.
2. **Objects** — *what do these words mean?* The things involved, what each
   one is, how they relate.
3. **Problem, then options** — only now.

Skipping the first pass is the subtler failure, because the block still looks
complete: the terms are all defined and the choices are all listed, and the
reader still cannot say why they are being asked. Observed 2026-08-13, one
revision after the terms were fixed: *"we know what every word/concept means,
but there is not enough context for human to reconstruct."*

**A block that asks a human to decide says what it is talking about** — the
objects involved, what each one is, how they relate — and only then names the
options. Every term the block uses is established *on this page*, even if it
was coined on an earlier one, because the reader is here and not there.

- **Options are named in terms of the objects, never in coinages.** "Re-carve"
  and "a fourth door" mean nothing to someone who was not in the conversation
  that invented them; "split the unit into two, one accepted and one refused"
  needs no prior context.
- **An abstraction gets an instance.** "A superseded row cannot point forward"
  is a shape; "unit C was accepted today, and if a discovery next week
  invalidates it, row C still reads ACCEPTED" is a thing that happened to a
  named row. Give the shape, then one instance from this project.
- **Answer the question the reader will ask.** If an option raises an obvious
  worry — does this add a loop, does this cost a rewrite — the answer belongs
  in the block, not in a reply to the question afterwards.

The test: cover the option names and read the block. Can someone who has never
seen this project say what the situation is and what each option would do? If
not, the block is asking them to guess and calling it a decision.

Stated by Anak on 2026-08-13, after reading one block ten times without
resolving it: *"this page needs human judgement, you don't want human to
guess… decompose things using metaphysics to identify things like objects,
relationship, properties, etc. then declare clearly what each are and how its
related."* Two blocks failed this on the same page — one named two coinages
with neither defined, the other described three gaps entirely in abstractions.

## The forks resolved alone (added 2026-08-31)

**Every report carries a short section naming the choices the agent made
without asking, and the alternative it rejected.** Two or three lines each, no
figure, near the foot.

This exists because of what a report structurally cannot do. A report is a
compression built around a decision the agent already knows how to pose — so it
can carry a *verdict* well and cannot carry a *reframe* at all. The reader
cannot correct a question they were never shown was a question.

The evidence is one day, 2026-08-31, where the highest-value corrections the
sponsor made were all rejections of the agent's question-space rather than
answers to its questions: that vocabulary work was reasoning word-by-word when
an analogy carries a whole domain; that an ordering needed to state its WIDTH
and not just its sequence; that a report needs an address per item because he
answers by voice; that "no work" means no gap AND no backlog. **None of those
was an answer to anything asked.** Each arrived because he saw the working, not
the report.

So the section is the cheapest way to put frame-level choices where an async
reader can reach them. It names the fork, the branch taken, and the branch not
taken — and it is explicitly NOT a list of everything considered, which would be
noise. The test: would the sponsor plausibly have chosen differently, and would
that have changed the shape of the work rather than one of its values?

A report with no forks worth naming says so in one line. That is a real state
and is different from omitting the section.

## The unreported-work audit indexes by REQUEST, never by output

Report-only is a constraint the sponsor imposes so the report is forced to be
complete: work that does not reach a report did not happen. Every report
therefore audits what was produced and not surfaced.

**Walk the sponsor's ASKS and check each one reached a report.** Not the
artifacts produced — the questions asked.

The distinction is the whole rule, and it was learned by getting it wrong on
the first attempt, 2026-08-31. That audit was built by scanning the repository
for records written that day. It found six records and a buried escalation —
and it **missed two direct questions the sponsor had asked and been answered
in chat only**, because those answers produced a decision and some code rather
than a record of the kind being scanned for.

An audit indexed by output can only find work that left the kind of trace the
auditor thought to look for. An answer given in prose leaves none. The
sponsor's asks, by contrast, are enumerable — they are the messages — so
indexing by request has no blind spot of that shape.

It is also a second instance of reaching for the nearest recently-used
mechanism: the day's method had been *record it*, so the audit looked for
records. The problem-typing step exists against exactly that.

## Color is legend-bound

**Any figure whose colors carry meaning states the mapping in a visible legend
adjacent to that figure.** This applies to every page in the explain-visually
series, not only decision briefs.

- The house palette (indigo · teal · amber · red) is a default *vocabulary*,
  not a self-explanatory code — the template defines intended meanings, but a
  reader sees only the page, never the template.
- **The legend binds per figure, not per page.** The same hue may legitimately
  mean different things in different figures (teal as "execution" in an
  architecture figure, teal as "new in this slice" in a build-order figure);
  when it does, each figure's legend says so, and the switch is called out
  rather than left to be noticed.
- A neutral/gray and a dashed-ghost style count as colors: "already exists"
  vs "not built yet" is exactly the distinction a reader will guess wrong.

Observed 2026-08-09 on the /work-graph stop-1 brief: two figures used the
palette consistently with the template's intent, no legend anywhere; the user
had to ask what the colors meant — "there exist implicit semantics of color
usage." Implicit semantics are decoration; only the printed legend is
information.

## Details and traps

- **The reply channel is chat, and that is structural, not a violation.** A
  static page captures no input; one reply line back through chat is the
  intended loop. The rule is about where *deciding-content* lives, not where
  the answer travels.
- **Defaults are commitments, not summaries.** Writing "✓ default" on a pill
  forces the recommendation to be one concrete choice; "either is fine"
  hiding in prose is the smell that the sheet was written before the thinking.
- **Redeploy the same file path** so the URL survives revisions — a reader's
  open tab must become the fixed page on refresh, not a stale sibling.
- These pages come out of `explain-visually` and already inherit charset,
  Enlarge, themes, and the AI-draft banner from its template; this file adds
  the decision-surface shape only.

## How to check

Manual, before publishing: for each question on the page, cover the rest of
the page and chat — can the reader pick a pill from this block alone? Then
check chat's draft message: delete everything except link + status + reply
format; if meaning was lost, move that content onto the page.

---

Added 2026-08-09, after both observed failures were fixed in the same
session's round-1 page. Extended same day, twice: the color-legend rule
(implicit palette semantics on the stop-1 brief) and the contract-not-plan
rule (stop-1 brief restructured — requirements + criteria in, file lists and
mechanism-baked checks out). Extended 2026-08-12 with the storyboard rule and
the split-surface name, after the third instance of the family (verbal
scenario stories, regenerated as storyboards). Applied to several pages;
current.
