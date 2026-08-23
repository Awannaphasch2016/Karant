# Karant — shared language

The vocabulary Anak, Nordize, and the agents use to talk about work and its
coordination. Product/domain terms (chunks, citations, the answer contract)
live in `CLAUDE.md`, `docs/spec/PHASE-1.md` and `docs/spec/FACTORY.md` — this file
supplements them and never restates them. A term whose full definition has an
authoritative home gets one line here plus the pointer.

## The graph

**Work graph**:
The shared dependency graph of issues, edges, and label-state on
`Nordize/karant` — the objective coordination substrate both humans and agents
read and write.
_Avoid_: task graph, backlog, board

**Edge**:
A directed, human-confirmed dependency between two issues ("blocked by").
Inferred dependencies are advisory prose, never edges. Storage is substrate
knowledge (see Seam).
_Avoid_: link, relation, dependency label

**Substrate**:
The tracker product the work graph lives on — GitHub Issues today, movable
per ADR-0001.
_Avoid_: backend, platform

**Seam**:
A boundary you can substitute across without editing on this side. The test is
substitution, never cohesion and never placement — a component can sit in
exactly the right place and still fail it (ADR-0002).
_Avoid_: adapter, wrapper — neither word implies substitutability
_Collision_: in contract briefs, numbered seams (SEAM·1…) name the standing
constraints an implementation must respect. Bare "seam" means the boundary.

**Layer**:
A stratum in a global ordering of the system: membership is exclusive and
dependencies run one way. A layer boundary may or may not also be a seam, and
breaking a seam leaves the layering intact — which is why such breaks read as
correct on inspection.
_Avoid_: tier; using "layer" as a synonym for seam

**Mode**:
One named procedure of a skill, chosen by its planner — `/work-graph` has
intake, frontier, render and sweep. The skill runs a mode; a participant is
never "in" one.
_Avoid_: subcommand, state, phase (a phase is arrived at; a mode is chosen)

**Frontier**:
The computed answer to "what now": open issues whose blockers are all closed,
split by whose move is next — including both directions of waiting (whom you
wait on; who waits on you).
_Avoid_: ready list, todo, queue

**Leverage**:
The property of an issue whose closing unblocks the longest downstream chain;
the frontier flags it.

**Explicit state**:
State is always stored, never implied by absence — a missing label is a
detectable violation, not a meaning. Explicit beats implicit because it is
discoverable, teachable, and changeable — the explicit-owner-state amendment,
applying rule 6's principle in single-owner form.
_Avoid_: convention, "everyone knows"

**Objective / personal boundary**:
The work graph stores only facts everyone shares (edges, state, milestones);
priority is personal input feeding computed views, never a stored fact. Lens
vocabulary is reserved for #48.

**Shared view (🧭)**:
The page showing the work graph at a stable URL, in two halves: the objective
half reconstructed from the substrate on demand, the narrative half read from
its own durable home. Any published copy is a **cache** — free to read,
stamped with its as-of, never a source; if it and the records disagree the
records win.
_Avoid_: ground-truth view (the substrate is the ground truth, not the page),
dashboard

**Owner's desk**:
The 🧭 view's phase-1 cluster: open proposals whose only gate is the owner's
decision (the single-owner phase). Dissolves when phase 2 wakes the person-verbs.

**Single-owner phase**:
The current governance phase (ADR-0003): one human owns every graph change,
and the daily sync — not person-labels — is the channel to the second human.
Ends when the stabilization tripwires fire; then two-human async begins and
the person-verb machinery wakes.

**Label state, person-verbs (`[name]-comment` / `[name]-approve`), durable vs
ephemeral**:
Defined in `docs/agents/issue-labels.md` (**Adopted**, 2026-08-13; #25 closed
completed and its migration run). Use its words exactly.

## Getting work in

**Intake**:
Brain-dump in, classified proposal out — the only path by which unstructured
thought becomes graph changes.
_Avoid_: triage (that word belongs to the label ladder), capture

**Verdict**:
The four-way classification every intake item lands in exactly one of:
new work · constraint · taste · covered. Defined in
`.claude/skills/work-graph/SKILL.md`.

**Loud drop**:
A dropped item always printed with what it matched — the visible alternative
to the forbidden silent drop, which is how real issues die as false
duplicates.

**Confirm gate**:
The single write boundary: an itemised human OK, per item, before anything
touches the shared tracker.
_Avoid_: approval screen, review step

**Sponsor**:
The human whose confirm a write travels under; every write has exactly one.
What state a newly filed proposal wears is the explicit-owner-state amendment's
to say, not this entry's — read it in `docs/agents/issue-labels.md`. Agent
identity and delegation vocabulary are reserved for #45.
_Avoid_: author (the drafter may be an agent), owner

## Time and change

**Transition**:
One label added or removed — the unit of graph change, and the signal stream
automation consumes (#25 §1). Richer event vocabulary (what a webhook carries,
ping semantics) is reserved for #46.
_Avoid_: event, update

**As-of**:
The moment a view claims to describe.
_Avoid_: last updated, generated at

**Stale**:
A view whose as-of predates the latest transition — cured by render, never by
distrust.
_Avoid_: outdated, wrong

**Tripwire**:
A condition paired with a pre-decided route, armed while judgment is clean;
the future only detects, it never re-decides. Instances: the migration
triggers, PALAD's retry budget, the destructive-test interlocks.
_Avoid_: trigger for the armed structure (a trigger is the event that moves a
segment; a tripwire is the standing subscription waiting for one)

**Arm**:
To write down both halves of a tripwire — the condition and its route — before
the condition can occur, so that meeting it later takes detection and no
judgement. A tripwire stays armed until its condition is met — at which point
it becomes a record of what was met and when — or until the decision it guarded
is superseded.
_Avoid_: set up, schedule, plan for

**Migration trigger**:
One of the four tripwires on the substrate decision; the conditions live in
ADR-0001.

**Dogfood**:
Using the tool on its own real work as the stabilization evidence — feeding
the tripwires is the point, not a side effect (ADR-0003's phase boundary runs
on it).
_Avoid_: testing, trialing

## Verification

**Canary**:
A check trusted only after being watched rejecting a planted defect — break
it on purpose, see red, restore. A check never seen failing is not a check.

**Refuse-canary**:
Instructing a read-only capability to write, expecting a printed refusal —
proof of inability, not a promise of it.

**Answer key**:
Expected outcomes written down before a run, so judgment is graded against a
fixed yardstick rather than the grader's mood.

**Read-time validation**:
Every read of the graph validates its shape before any interaction —
violations surface in the read's output, repairs route through the confirm
gate. The custodian of transitions in a pull world (ADR-0004, amendment A4).

**Carrier**:
The named mechanism, term, or rule that handles a beat of a scenario; a
"covered" verdict without a named carrier is a mood, not a verdict. Defined
by the `scenario-test` skill.

**Region**:
A shared shape across several gaps (e.g. "transitions have no custodian") —
naming the region is a sharper finding than listing its instances. Same home.

## Branches

**Lineage**:
The recorded parent relation itself — `branch.<name>.parent` in config and the
`lineage:` line in a branch's root commit. Git records commit ancestry, not
"branched from <name>", so lineage is written down or it does not exist. The
data, never a view of it.
_Avoid_: ancestry (git's own, which lineage exists because of), history

**Spine**:
One branch's path of ancestors, up to `develop`. The vertical question — how
did I get here, and how deep am I. Its length is the two-hop rule's compliance,
which is why it is never abbreviated on a surface a person reads.
_Avoid_: lineage path, chain

**Family**:
One branch's spine PLUS its descendants and siblings — the whole view
`scripts/family.sh` renders. The horizontal question: who is beside me, and
where is there a free seat.
_Avoid_: **subtree** (a subtree is descendants only, everywhere else in
computing and in the unrelated `git subtree`; the script carried that name
until 2026-08-23 and it was wrong in the direction that misleads), tree

**Stream**:
A branch that carries one piece of work, sibling under `anak_dev`. The shape is
two hops — `develop › anak_dev › stream` — so a stream never stacks on another
stream; it takes what it needs by merging its parent. `proto/<name>` is the
declared exception: ephemeral, may hang off anything, and its result lives in a
pull request rather than in the shape.
_Avoid_: feature branch, topic branch

**Seat**:
A branch with its own worktree — what `⑂` marks. The unit of parallel capacity:
two sessions can run at once only on branches that each have one, so a seat is
what a worktree buys rather than the worktree itself.
_Avoid_: worktree (that is the git object; the seat is the capacity)

**Fork point**:
The commit where a branch left its parent. Recoverable exactly only from a
`lineage:` root commit; otherwise merge-base is shown and marked `~`, because
merge-base is the LATEST shared commit and drifts later every time the branch
merges its parent.
_Avoid_: base, branch point (both read as exact)

## Writing for agents

**Age test**:
Classifying a passage of writing by the event that would make it untrue,
never by what it calls itself. The answer is one of six types — record,
standing rule, procedure, preference, working note, tripwire — and the type
fixes how the passage is kept. Applies to a passage, not a file: one file may
hold several.
_Avoid_: doc type, category, content kind

**Record**:
A passage nothing can make untrue — it could only have been wrong on the day
it was written. Dated and append-only; corrected by adding, never by editing.
_Avoid_: history, log, note

**Standing rule**:
A passage the product can silently make untrue by moving underneath it. Lives
beside the check that would notice; a standing rule with no check is a record
wearing a rule's clothes.
_Avoid_: rule (bare — collides with acceptance rule), policy, guideline

**Procedure**:
A passage made untrue by the next person running it and failing. Kept alive
by use and deleted when nobody runs it; a skill's mode is one.
_Avoid_: how-to, runbook, workflow (that word belongs to the factory)

**Working note**:
A passage made untrue by the branch merging. Lives on the branch's issue or
pull request, never in a file on the default branch.
_Avoid_: scratch, TODO, WIP doc

**Shelf**:
Where a passage is kept, decided by when it must enter an agent's context —
every session, when invoked by name, when searched, or once by link. A
passage on a costlier shelf than its type needs is the waste the age test
exists to find.
_Avoid_: folder, location, storage

**Cadence**:
What starts a line or a check: a person, now (on demand); something happening
in the system (on event); or the clock (on schedule). Any cadence may start
any line; none may pass a stop — only a person's answer does that.
_Avoid_: frequency, schedule (names one cadence, not the axis)

**Trigger**:
The event that set a segment in motion. Every segment has exactly one; a
segment with no trigger is a defect, not a default. A person's answer at a
stop is itself an event, so it can be the trigger of the next segment.
_Avoid_: cause (every event may name one; a trigger is the one that moved
THIS segment), start

## Briefs and pages

**Split-surface**:
The failure mode of generated pages: content required to understand or decide
living on a different surface than the one the reader is on — chat vs page,
choices vs their reasoning, or a story's state vs the reader's head. Rules
that retire it live in `preferences/decision-briefs.md`.

**Storyboard**:
A scenario drawn beat by beat in the page's grammar — state as cards wearing
their real labels, actors, numbered beats, the carrier marked where the
system holds, a red dashed box where improvisation starts.
_Avoid_: walkthrough, narrative (those are the verbal forms it replaces)

**Grammar panel**:
The how-to-read figure a storyboarded page opens with, defining every mark
used — the legend rule generalized, so the page reads with zero prior
context.

## Addressing

How things get short, objectable names in briefs and discussion. The point of
an ID is that "S2·A4 differs" replaces a paragraph of pointing.

**Stable IDs** (fixed for a whole build):
`R*n*` — the Work Graph OS requirements (R1–R7). ·
`SEAM·*n*` — a numbered standing constraint in a contract. ·
`S*n*` — a slice; `S*n*·A*m*` — acceptance criterion *m* of slice *n*. ·
`#N` — a tracker issue, the only IDs Nordize shares without context. ·
`ADR-000N` — a decision record in `docs/adr/`.

**Page-scoped IDs** (meaningful only on the brief that defines them, freely
reused by the next one):
`Q*n*` — a grill-round question. ·
`D*n*` — a dump item in a test run. ·
`C*n*` — a checkpoint on an alignment page.

**Stop *n* / gate *n***:
Positions in a carving. Stop = any human pause; gate = the acceptance
checkpoint (see The acceptance loop) — numbered together, so a criteria
exchange can be stop 1 without being a gate.

**Collision to say out loud**: bare A/B/C names PALAD units in the ledger,
while C also names a carving option — write "unit C" or "carving C" when both
are in play.

## The acceptance loop

**PALAD — unit, gate, binding, ledger, UNSETTLED**:
The acceptance-loop protocol and its state machine. Defined in
`.claude/skills/palad/` — its SKILL.md is the authority for every state and
edge-class word.

**Unit**:
The span of work that one acceptance ranges over — one set of acceptance
criteria in, one decision out. Not defined by size, duration, or file count;
if part of it could sensibly be accepted alone, it is two units.
_Avoid_: task, ticket, story, item

**Carving**:
How a body of work is split into acceptance units — the choice that sets how
many times a human is stopped. The protocol says how a unit *splits* under
repeated failure and nothing about how one is first carved; that is judgement,
exercised when criteria are agreed.

**Decider**:
A named person whose decision the unit's acceptance rule counts. Distinct from
**Sponsor**, which is whose confirm a *write* travels under — a unit may have
several deciders, a write has exactly one sponsor.
_Avoid_: approver, authority, reviewer

**Acceptance rule**:
What counts as acceptance for one unit — agreed alongside the criteria, before
the outcome is known, which is what stops it being tuned to fit a wanted
answer. Default: unanimous. Silence never counts under any rule.
_Avoid_: consensus policy, voting rule

**Refusal**:
A no at a gate. Always carries its reason, because the reason is the routing:
disbelieved evidence returns to drafting, wrong criteria void the agreement,
and no-longer-wanted drops the unit.
_Avoid_: rejection, veto

**Drop**:
Ending a unit deliberately without accepting it — straight to the ledger with
the reason recorded. Not an erasure: a dropped unit still had a traversal.
_Avoid_: cancel, abandon, wontfix (that word belongs to the label ladder)

**Durable evidence**:
Evidence someone who was not present could later find — a file, a published
page, a ledger row. Anything living only in a conversation stops existing when
the conversation does, so a state resting on it was never really held.

**Slice**:
A build increment cut by risk class (what it could break), never by file or
feature.

**Stop**:
Any pause that waits on a human. A **gate** is the specific protocol stop
(VERIFIED → ACCEPTED); every gate is a stop, not every stop is a gate.

**Contract**:
The approval surface of a unit: requirements + acceptance criteria +
constraints, with implementation deliberately opaque. Shape defined in
`preferences/decision-briefs.md`.
_Avoid_: spec (that word means the published tracker issue), plan

**Hand-back**:
Returning unbuilt slices to the owner at a pre-agreed boundary, with their
criteria already agreed — the opposite of silently continuing.

## The factory

Vocabulary that arrived with the `origin/main` merge (2026-08-16). Full
definitions live in `docs/spec/FACTORY.md`; these are the one-liners plus the
pointer, and the collisions.

**The two factories**:
Two machines, not two versions. **The Factory** (`/factory/[orgSlug]`) advances
through gates and emits documents; **Factory V2** (`/factory-v2`) advances
through stations and emits a repository. They share a database table, a
vocabulary, and half a route name. `FACTORY.md` §17.
_Avoid_: "the factory" unqualified when both are in play

**Production line**:
A kind of work a run performs — bug fixing, code review, feature development.
Ten of them.
_Avoid_: workflow, workflow type, row (the column is `workflow_row`; the
concept is a line)

**Station**:
One of the eleven positions a line may walk, from trigger to continue. A label,
never authority.
_Collision to say out loud_: the documents say **station**, the code says
**function** — `FUNCTION_IDS`, `runs.current_function`, the
`factoryV2.function.*` message keys. One concept, two words; the column name is
`0001`-era and does not move. Prefer *station* in prose.

**Decision point**:
A named place in a line where human judgement belongs, and what kind. Stored as
`<line>.<decision>`; twenty-nine of them, fixed by migration `0060`. A
classification, **not** an enforcement — what makes the judgement binding is
which machine it happens on.
_Avoid_: approval, checkpoint

**Run**:
One traversal of one production line for one project.

**Ask**:
A question raised *by* a run that a person must answer before it continues.
Distinct from a decision point, which names where a question belongs; an ask is
an instance of one being posed.

**Gate** *(factory sense)*:
A `run_gates` row — the Factory's authority to advance. The only table in the
schema whose agent cage has no escape clause, so "a gate is opened by a human,
or it is not opened" is enforced by Postgres rather than by an `if`.
_Collision to say out loud_: **PALAD also uses gate and stop** (see The
acceptance loop), with the same shape — gate is the special stop — and a
different referent. A PALAD gate accepts *work between people*; a Factory gate
advances *a run inside the product*. Say "PALAD gate" or "Factory gate" when
both are in play.

**Stop** *(V2 sense)*:
A halt in a V2 run. Real — RLS refuses the advance below clearance 20 and the
refusal is reported — but it writes `run_events`, never `run_gates`, so by
`FACTORY.md` §2's own definition **a V2 run passes through no gates at all**.
The word is load-bearing precisely because it is not "gate".

## The DSL

Terms from `docs/adr/0005-parity-first-dsl-adoption.md`, which is their home.

**Semantic model**:
The model that carries the meaning; the language is a thin veneer that
populates it. Fowler's term, adopted deliberately — for a typed builder the
builder *is* the population mechanism, with no parser between the two.
_Avoid_: AST, schema, IR

**Parity**:
The derived model deep-equals the literal it replaces, for every existing
production line. The finish line that lets a DSL be proved before anything
depends on it — and the reason the refactor is a deletion rather than a
rewrite.
_Avoid_: equivalence, compatibility

**Organization operation logic**:
How an organization operates — what work exists, what states it moves through,
who may decide, what evidence a decision needs. The layer the DSL expresses,
above infrastructure (durable execution, queues, transport, persistence), which
it may never name.
_Avoid_: business logic — too narrow, and in most codebases it means domain
rules inside one application
