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
- the page states the reply protocol: what a minimal reply looks like, and
  that **silence on a question means the marked default is taken**;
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
