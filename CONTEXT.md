# Karant — shared language

The vocabulary Anak, Nordize, and the agents use to talk about work and its
coordination. Naming ratified 2026-08-29: **the glossary** is this artifact —
the file and its entries; **shared language** is the practice it serves.
(_Avoid_: "shared vocab" — conversational drift naming neither precisely.) Product/domain terms (chunks, citations, the answer contract)
live in `CLAUDE.md`, `docs/spec/PHASE-1.md` and `docs/spec/FACTORY.md` — this file
supplements them and never restates them. A term whose full definition has an
authoritative home gets one line here plus the pointer.

Terms carry a **_Provenance_** line saying where the word came from —
`borrowed` (and from which field), `narrowed` (borrowed, with the restriction
stated), or `coined` (no counterpart exists). The rule it enforces: **borrow a
word and its definition, or coin a new one — never borrow a word and redefine
it.** A borrowed word carrying a local meaning is worse than an invented one,
because the reader applies the textbook meaning and is silently wrong. Older
entries are unmarked until they are next touched.

A borrowed term is also a **guardrail**: this file is loaded every session, so
the word chosen decides which body of prior knowledge a reader — model
included — reasons with. That is the reason to borrow, and the reason a partial
borrow is the dangerous one: gaps get completed from the source domain anyway,
silently. So where a term comes from a field Karant only partly follows, the
entry names the **_Tradition_** it belongs to and **_Where we depart_** from it.
Recruiting the right structure and pre-empting the wrong inference are one job,
not two. `_Tradition_` may carry the DERIVATION CHAIN, not just the endpoint —
the sequence of theories an entry's concept was reached through — because each
citation is a prime (see **Priming**): two words load a whole pre-verified
structure into the reader, and a recorded chain lets a later reasoning agent
re-walk the derivation instead of re-trusting the result.

**Concretize when the concrete thing is constitutive; generalize when it is
merely current.** The age test, applied to a definition: what would make this
untrue? *Gate* is a `run_gates` row because authority enforced by a table with
no escape clause is what the word means — move the row and the term loses its
sense. *Event* is not a `run_events` row, because events stored elsewhere would
still be events. Constitutive structure goes in the body; merely current
structure goes under **_Realization_**, where it can be edited without
re-deciding the term. This is the trade-off worth spending time on: too
concrete and the product moves underneath the definition; too general and the
reader fills the gap from their own priors, silently.

### The four classes a marker can belong to

Every marker answers one distinct question, and each exists because a distinct
failure actually bit. **Identity** — the definition body, what the term is.
**Boundary** — `_Avoid_`, `_Collision_`: what it is not, locally. **Ancestry** —
`_Provenance_`, `_Tradition_`, `_Where we depart_`, `_Not a departure_`: its
relation to the outside. **Embodiment** — `_Realization_`: what carries it
today, and may stop.

`_Note_` is deliberately unclassed. A catch-all is where a taxonomy goes to
die, so it stays prose and never becomes the escape hatch.

**Every marker is optional, permanently.** Written when discovered, never to
complete a row. A departure written to fill a slot is worse than an absent one,
because the file's own reading — see *the departures are the measurement* —
counts it.

> **Open, seeded 2026-08-23.** The four classes are settled; the *schema* is
> not — which markers are required, whether one term may carry two of a kind,
> and whether a guard can read them. Deliberately unfinished: four of the seven
> markers have a single instance each, and a shape fixed from one example is
> designed against an imagined need, which is the trap `ADR-0005` names for the
> DSL.
> **What closes it:** a marker reaching roughly five real instances has shown
> what shape it wants. `_Avoid_` and `_Provenance_` are long past that;
> `_Collision_` is at the line; the rest are not close. Counts as of seeding
> are in `docs/adr/0007-borrowed-vocabulary.md`, which is dated and therefore
> allowed to go stale.
> **How it closes:** by touch, not by a task. Whoever next writes one of the
> thin markers is the person who learns what it wants. The procedure for doing
> that is `/semantic-alignment`; a seed without a procedure for reading it is
> only text.

State a departure at the **altitude of the tradition named**. If the tradition
is a way of thinking, a missing component is not a departure from it — it is a
fact about implementation, and listing it claims more distance from the source
than exists. That costs exactly what the borrow was for.

**This file is a current state, not a final one.** Borrowing is the early stage
of a process: narrowings and departures accumulate until a term's meaning is
held by the terms around it rather than by the field it came from, and its
provenance becomes history rather than instruction. When enough terms have
naturalised, the set closes into Karant's own semantics — reached by traversal,
not by decision. The direction is slow on purpose: an entry changes when the
change is **significant and beneficial**, never to tidy.

**The departures are the measurement.** A term borrowed with nothing under
_Where we depart_ is one its source field still owns entirely. A term with real
departures is somewhere Karant is doing work of its own. So the shape of this
file over time is a reading on issue #67 — the tripwire on adopting an existing
standard over a custom DSL — and not only a glossary.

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
_Collision_: in contract briefs, numbered seams (SEAM·1…) named the standing
constraints an implementation must respect. That form is RETIRED (see
Addressing) — no contract under `changes/` uses it, and bare "seam" means the
boundary.

**Layer**:
A stratum in a global ordering of the system: membership is exclusive and
dependencies run one way. A layer boundary may or may not also be a seam, and
breaking a seam leaves the layering intact — which is why such breaks read as
correct on inspection.
_Avoid_: tier; using "layer" as a synonym for seam

**Mode**:
One named procedure of a skill, chosen by its planner — `/work-graph` has
intake, frontier, render, lens and sweep. The skill runs a mode; a participant
is never "in" one.
_Avoid_: subcommand, state, phase (a phase is arrived at; a mode is chosen)

**Frontier**:
The computed answer to "what now": open issues whose blockers are all closed,
split by whose move is next — including both directions of waiting (whom you
wait on; who waits on you).
_Avoid_: ready list, todo, queue

**Leverage**:
The property of an issue whose closing unblocks the longest downstream chain;
the frontier flags it. Counted over **hard edges** (stored `blocked-by`) PLUS
**soft edges** — makes-easier/quicker relations, inferred at read time,
offered as inference and never stored (amended 2026-08-26, with the lens's
leverage criterion).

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

## Priority and motion

Vocabulary of the lens's action layer, settled 2026-08-26 while designing the
Move Board. The visual is a preview; these words are the agreement it renders.

**Move**:
The next physical action on an item — what GTD calls the next action. Seven,
the closed catalogue: **DO · DRAFT · UNBLOCK · SPLIT · DELEGATE · ASK · FILE**.
A task is never doable; only its move is.
_Provenance_: borrowed (GTD — projects vs next actions); the catalogue coined
_Avoid_: step, todo, action item

**Conversion**:
The move that splits a person-blocked constraint into a draftable part (agent,
now) and a verdict (person, one word). Usually the agent's highest-leverage
act — it turns a design session into a review.
_Provenance_: coined; kin to Theory of Constraints' *exploit*
_Realization_: run 3 — the gap-5 design drafted while #73 wore "waits on Anak"

**Constraint** *(lens sense)*:
The one item that binds the system now, and the board's cardinality-1 band —
a second item in the band means the constraint was not actually identified.
Binds one of two ways, and the band declares which: **⚡ leverage-bound**
(widest unblock; conversion moves apply) or **⏰ deadline-bound** (slack ≤
buffer; finish-only — no decomposing, no delegating around).
_Provenance_: borrowed (Theory of Constraints — identify · exploit ·
subordinate · elevate · repeat)
_Where we depart_: an override or a deadline can move which constraint binds;
ToC's constraint moves only when elevated.
_Avoid_: bottleneck (names the pipe, not the item), top priority

**Preemption**:
A deadline-bound constraint taking the head of the chain. It **queues** the
leverage constraint, never deletes it — and zero-cost moves on the queued item
(an ASK) survive, because a deadline binds build capacity, not a one-word
answer. Every preemption rechecks ALL goal lines: a satisfied deadline can
silently break the next one.
_Provenance_: borrowed (scheduling)
_Avoid_: interruption, cancellation

**Goal**:
A deadline-bearing objective — "demo Tuesday", "receipts curated by Thursday".
Not necessarily a task; stored as a **milestone** so it survives the
conversation (a deadline that dies with a session guards nothing).
Amended 2026-08-30, superseding the 2026-08-29 versioning note (which
let a version carry its own date): a goal takes the O+KR SHAPE — the
objective names the ambition; its key results are measurable outcomes,
each naming the command or check that proves it ("what is true after",
never "what was done"). VERSIONS SHARE THEIR GOAL'S DEADLINE: G1.N is the
same goal, same date, scope pushed higher with time already won — the
sponsor's racing image: ahead in this race, push for the record; never in
a way that costs the next race (the guard rail: stretch work may not
damage the next goal's starting condition). A version that misses
DISSOLVES (see Dissolve); its committed core, once BANKED, keeps its
DELIVERY PIN. A lineage renders as ONE goal on every surface; a new
letter means a new shape and a new date.
_Tradition_: OKR (Grove; Doerr's formula — "I will [Objective] as
measured by [Key Results]"), committed-vs-aspirational split included.
_Where we depart_: no review ceremony, no cascading, no grading ritual —
(the word "cadence" is this glossary's, and means something else — see it) —
single-owner phase; and the guard rail is ours, absent from OKR practice.
_Realization_: milestones cannot version — the title carries it; the
G1.1 milestone's Friday date contradicted this entry for one day and was
corrected 2026-08-30 in the same change that landed it.
_Provenance_: narrowed (the ordinary word, restricted to deadline-bearing)
_Avoid_: task (a goal may span many), deadline (that is the goal's date)

**Banked**:
A goal (or version) whose work is finished ahead of its date but not yet
delivered — it leaves the work queue and stays on the Horizon wearing its
delivery pin, because finished-but-undelivered proves nothing to the
client ("reviewed is not runs", applied to goals).
_Provenance_: coined (ordinary word narrowed — winnings secured but not
yet paid out).
_Realization_: G1 v1.0, banked 2026-08-29, delivery pin Tue 2026-09-01.
_Avoid_: done/closed (those mean delivered), finished (ambiguous between
work and proof)

**Dissolve**:
What a missed stretch version does at its deadline: it stops being a
goal; its unfinished key results are SCORED (0.0–1.0, OKR-style) and
returned to the pool as tasks carrying their scores, for the next goal to
re-prioritize on merit — never automatic carry-over, never sunk-cost
inheritance. Dissolution must leave the pool clean: damage is
disqualified from stretch work before it can be inherited.
_Tradition_: Scrum's timebox rule — an item that does not meet the
Definition of Done "returns to the Product Backlog for future
consideration".
_Where we depart_: returned items carry their attainment scores; and the
no-damage guard rail is constitutive, not etiquette.
_Realization_: the planned Tuesday scoring of G1 v1.1.
_Avoid_: cancel (implies the work was wrong), rollover (implies automatic
inheritance)

**Delivery pin**:
A dated obligation inside a goal lineage: the moment banked scope is
shown to its audience. Not a goal and never an anchor — it holds only its
event work, and it survives version bumps unmoved.
_Provenance_: coined (a pin on the timeline, holding one act).
_Realization_: Tue 2026-09-01 10:00 BKK — G1 v1.0's demo.
_Avoid_: deadline (that is the goal's), milestone (the substrate word)

**Slack**:
Time until a goal's line minus estimated remaining work on its chain,
blockers included. While slack > buffer, leverage rules and nothing
interrupts; at slack ≤ buffer the goal's chain becomes the constraint and the
agent says so in wrap-up terms, with a resumption plan.
Amended 2026-08-30: computed CHAIN-AWARE over the goal queue — for goal
k, time-to-k minus remaining work of goals 1..k sequenced; the anchor is
the minimum-slack goal. Versions do not touch this arithmetic (same date,
one lineage); an undated future goal renders as a visible, uncomputed
ghost — absent and zero stay different facts.
_Provenance_: borrowed (Critical Chain / scheduling — buffer management;
the amendment extends the same tradition: buffers over the project chain,
not per task)
_Avoid_: margin, headroom

**Velocity factor**:
Measured actual-vs-estimate ratio, computed from finished actions' records —
what scales every projection on the Horizon. Estimates are t-shirt rough; the
buffer absorbs their error, and the factor tightens as evidence accumulates.
_Provenance_: borrowed (agile velocity; evidence-based scheduling)
_Avoid_: speed, productivity

**Buffer**:
The part of slack you pretend you do not have — insurance against estimates
being guesses, spent only by surprises, never on wants. Sized fat while
estimates are uncalibrated; shrinks as actuals accumulate. Only slack BEYOND
the buffer is truly free.
_Provenance_: borrowed (Critical Chain — pooled project buffer, watched
instead of policing tasks)
_Avoid_: margin, padding (padding hides inside estimates; a buffer is pooled
and visible)

**Pace panel**:
The Move Board's instrument row — three gauges, one glance-question each:
**fuel** ("how much chill can I afford?" — slack vs buffer, insurance zone
hatched, only the surplus free) · **pace** ("is chill self-sustaining?" —
required rate as a tick whose TREND is the real reading: flat sustains,
falling compounds ease, rising means lock-in approaching) · **traction**
("is the work on the dry line?"). Instruments, not alarms: dim by rule,
colour is a claim each gauge earns separately — fuel first (pure arithmetic,
once ~3–5 actuals exist and the buffer is right-sized once), pace inherits
via the tick-trend, traction last if ever. The driver stays in control; only
the slack rule preempts, in wrap-up terms.
_Provenance_: coined; gauge form borrowed (Few's bullet graph, de-clawed —
no colour bands until promoted)
_Avoid_: dashboard, alarms, status

**Traction**:
Whether effort lands ON the goal chain — the dry line — or off it. The
panel's permanent candidate: every cheap proxy lies, and a gauge that flags
deliberate detours as "distraction" is a nag, not an instrument. Rendered as
a dashed frame; may never fill.
_Provenance_: borrowed (racing — grip vs wheelspin; the dry line is Anak's)
_Avoid_: focus score, productivity, distraction meter

**Move Board**:
The lens's visual, in cockpit order — gauges before the track: the **pace
panel** · the constraint band (cardinality 1, binding type declared) · the
**Horizon** · the queued **spine** (important, serialized by dependency —
urgency is rank there, not a judgment) · the delegate **pool** · the
excluded **ground**.
Quadrants collapse into spine+pool+ground because the constraint ordering
makes urgency ordinal wherever it reaches.
_Provenance_: coined (Eisenhower quadrants + GTD waiting-for + move verbs)
_Realization_: the 🎯 page; committed into lens.md 2026-08-26 (the move catalogue, the singular band, the slack rule)
_Avoid_: dashboard, quadrants (the geometry it replaced)

**Horizon**:
The Move Board's time strip: the active chain laid left-to-right with **goal
lines checked, not obeyed** — markers drift with the velocity factor, nothing
fires while every marker sits left of its line, and the goal-constrained
resequencing is computed at crossing time as the reminder, never maintained
as a standing plan. **Forward-only, two zones**: spent blocks leave (their
contribution lives in the velocity factor); the goal line divides
*must-fit-before* (full blocks, slack-governed) from *flows-after* (the
continuing spine — visible so the next constraint can be seen, but dim,
capped at ~3 and faded, because beyond-goal estimates get fictional fast).
_Provenance_: coined; mechanism borrowed (Gantt milestones + Critical Chain
fever chart)
_Realization_: lens.md step 6 (computed once milestones + estimates exist;
the strip on the 🎯 page is a MOCK until then)
_Avoid_: **runway** — cockpit's token gauge already owns that word for the
same reader; a false friend by construction. Also timeline, schedule (a
schedule is obeyed; the Horizon is checked)

**Lap** (and **race**, **box**, **stint**):
The unit of a working session's *context life*: one compact = one lap; the
whole session = the race; compacting = **boxing** (a pit stop); the **stint**
record is the history of lap lengths. A lap ends when context fills, so lap
length in turns is itself a reading — more turns per lap means lighter burn
per turn. You drive the current lap (the only thing the next prompt can
affect); past laps are telemetry. The moment after boxing is the `/felt`
moment: the closed lap is judgeable — was the box rain (rot forced it) or
planned (chosen to set up the next lap)?
_Provenance_: borrowed (motor racing), definitions Anak's — grew out of a
display defect (a race-scope numerator over a lap-scope denominator read
616%)
_Realization_: cockpit plugin 0.5.x — the lap/race mix bars, stint cadence
line, box line, and `laps.<hash>.json` telemetry
_Avoid_: **lab** as a line name beside lap (one letter apart, two meanings —
renamed `dials`); session for the lap (a session is the race)

**Piloting** (vs **telemetry**):
The two consumers of session instruments, and the split that decides what a
statusline may show. Piloting is driving the current lap — glanceable
proportions, absolute counts for marginal leverage, no history. Telemetry is
what engineers read after the stint — per-lap records, trends, comparisons;
it lives in files, never on the cockpit. A reading that serves analysis but
not the next prompt belongs to telemetry.
_Provenance_: borrowed (motor racing/aviation), split applied by Anak
2026-08-27
_Avoid_: analytics dashboard (a dashboard conflates the two consumers)

**The Garage**:
The live-coding cohort session: invited people who already understand
live-coding basics build alongside the agent, and each person's own workflow is
**harvested** and built live into a capability they keep. It is a hands-on build
space, not a lecture — the counterpart to the pit wall (where a race is *run*),
the garage is where the car is *built and tuned*, together. Named 2026-09-03
(Anak chose it over *Paddock* / *Build Jam*); it doubles as the public/marketing
name for the cohort.
_Provenance_: extended (motor racing — the garage as the team's hands-on build
bay; sits in the same domain as car/seat/driver/pit-wall)
_Realization_: milestone C1; `docs/outreach/cohort/` (session plan + marketing)
_Avoid_: **workshop** (overloaded — a code workspace, and a training seminar);
naming it a "class" or "course" (it is a build session, not instruction)

**Pit board** (vs **tick**):
A **human/world-activated** signal that changes what the agent does — fired by a
person who can see the real world (the crew hold a board up to the driver as the
car passes), at the moment the world is ready, NOT by a clock. Its pair is the
**tick**: a clock-activated cadence (the 10/15-min wakeups). A pit board is
raised by the human ("I'm about to leave — remind me of X") or, higher up the
ladder, by an external world-signal (a location feed); the agent cannot know its
moment on its own. Named 2026-09-03 (Anak chose it over *cue* to stay in the
racing domain and keep the analogy leak low).
_Provenance_: extended (motor racing — the pit board the crew signals the driver
with; same domain as car/seat/driver/pit-wall/garage)
_Realization_: the flag/leave-reminders (rung 0: human says the word → agent
fires held reminders); rung 1 = a location signal fires it proactively. Gap
holds the ladder.
_Avoid_: **flag** (too crowded — flag=boolean/mark and flag=raise-an-issue in
software); **cue** (borrows the theatre domain — a leak); **tick** is its
opposite, not a synonym

**Watch** (meta-object):
A persistent observation of a source that remembers its last-seen **baseline**
and, on each look, surfaces only the **diff** to its **subscribers**, then
advances the baseline. State held by a watch is *derived by folding its event
stream*, never mutated in place. The first formally coined meta-object
(Anak's naming ruling, 2026-09-04); a candidate DSL primitive.
_Provenance_: borrowed (etcd/Kubernetes `watch` — an established observation
from a revision baseline that streams changes to subscribers).
_Where we depart_: the subscriber/notify half and the baseline-advance are
explicit parts of the object, and it runs cross-domain (issues, inboxes,
transcripts, people) rather than over one store's keys.
_Realization_: the label-transition notifier; the email thread watcher; the
seat knowledge-state diff; `scripts/poke.mjs` (state = fold(events)).
_Avoid_: **watcher/observer/tracker** as loose synonyms (this is the canonical
term); **polling** (a transport mechanism a watch may use, not the object).

**Authorizer** (meta-object):
The derivation of what a principal may do: effective capability is **computed
at the point of use** as (the identity's attributes) ∩ (the environment's
policies) — and **never stored on the principal**. It is the "what it can do"
half of the what-it-is / what-it-can-do split; storing capability per-user is
its anti-pattern, because a stored grant cannot auto-adjust when identities or
policies change. Layers compose restrictively (AND, never OR) under one
declared policy source.
_Provenance_: coined here 2026-09-04; **name ruled by Anak the same day**
("authorizer is good"), so it is canonical rather than a working label.
_Realization_: RLS is the reference implementation (row visibility derived at
query time from `auth.uid()` + policies); the 5-role ladder's clearance vs
assignment (0003).
_Avoid_: **permission table / per-user role list** (the stored-capability
anti-pattern); **ACL** (names a storage shape, not the derivation).

**Agenthood** (status):
The **earned status** by which a meta-object or unit may act as an agent —
granted by **charter** (declared purpose, capabilities, duties), requiring
**registration** in a registry to have **standing**, holding **licenses**
(scoped, expiring, revocable capability grants), bearing **liability** (blast
radius traced to the charter), and ending in **dissolution** (revocation).
The personhood test: a thing earns agenthood only if it needs autonomy,
longevity, or concurrency — otherwise it stays a function. Under one
sovereign: Anak charters and revokes.
_Provenance_: borrowed (legal personhood / incorporation — a conceptual object
granted the status of an acting person by a defined process).
_Where we depart_: **one sovereign** — no separation of powers and no rights
against the sovereign; checks are hierarchical conformance to the declared
source, not co-equal branches.
_Realization_: the seat-casting registry (the census); MCP connection expiry
(0054) as a license; the intelligent-unit charter.
_Avoid_: calling anything that runs an "agent" (agenthood is earned by
charter, not conferred by execution); **citizenship** (close, but imports
rights-against-the-state we explicitly do not have).

**Amanuensis** (role, per-act):
The hand that executes an outward act — email, commit, PR, issue — in a
principal's name, after the principal's ruling, under credentials that are
not its own authority. A per-act role, never a standing status: PR #126 was
Nordize's ruling executed by the hand at Anak's credentials, and nothing
about that touches the sovereign ladder in **Agenthood**. Instances: every
agent-sent email under `preferences/agent-sender-identity.md`; every commit
authored as Anak with the agent trailer; the seat protocol's outward-facing
clause.
_Provenance_: borrowed (scribal/legal tradition — Merriam-Webster: "one
employed to write from dictation or to copy manuscript"; law's *signature by
amanuensis*: a signature made by another's hand at the signer's direction is
the signer's own signature). Ratified by Anak 2026-09-05, after an
independent permutation walk (record in `docs/record/analogy-register.md`).
_Where we depart_ (two of the tradition's defining traits are inverted, on
purpose):
(1) **declared, never invisible** — the legal amanuensis is undetectable by
design; ours must announce itself in the act. The phantom rule applied to
the hand.
(2) **drafting judgment allowed, ruling judgment reserved** — the
tradition's hand transcribes verbatim; ours composes (wording, structure,
framing), and only the RULING belongs to the principal at a gate. The
tradition's word does not carry that craft-vs-ruling split; this entry is
where it is stated.
_Avoid_: **"X's amanuensis"** for the principal — "Anak's amanuensis"
misparses as *serving Anak* even when Anak is the hand; write "amanuensis
**for** X". And the word does NOT cover work at a non-delegable gate
(drafting-for-review, presenting a decision): an amanuensis presumes a
ruling already made, so it names the role only after the gate opens.
_Note_: the racing-identity vocabulary (seat, driver — load-bearing in the
roster and commits, not yet entries here) is this term's natural neighbor;
whether amanuensis sits inside that domain or beside it is unreconciled,
said here rather than stepped around.

**Glory sweep**:
The deliberate batch-clearing of side quests from a position of surplus —
work that scores **championship points, never race points**: it does not
move the goal's completion marker, and it is only taken when slack affords
it. As a unit: the aggregate of a session's residue (started-not-finished,
discussed-not-committed, promised-not-filed — EXCLUDING what the tracker
already holds), carrying one estimate, rendered in the Horizon's slack zone
so it is comparable to main-quest blocks on the same time axis. Its cost is
read on the pace tick ("+0.1 active-hr/day"), not just the slack number —
slack answers "can I afford it at all", pace answers "what does carrying it
feel like per day". The radio call: **"do we have a free pit stop?"** —
does current slack afford a sweep of roughly this size, answered from the
board's live facts.
_Provenance_: coined by Anak 2026-08-27 (named during the day's own sweep);
analogy: the **free pit stop for fastest lap** — a lead bigger than a stop
costs, spent on a point that has nothing to do with this race's finishing
order. The blocking-for-a-teammate variant was considered and REJECTED: it
imports an adversary, and the work graph has no opponent
_Avoid_: **sweep** unshortened — work-graph's `sweep` mode (tracker
hygiene, #57) owns the bare word; glory sweep is always two words. Also
backlog grooming, cleanup (both hide that this is surplus SPENDING, a
choice priced in pace)

**The two registers** (a vocabulary-governance rule):
The glossary's analogies run in two families on two axes — the **RPG
register** (main quest, side quest, glory sweep) names *work*: items,
goals, discretionary vs required; the **racing register** (lap, race, box,
stint, pace, fuel, dry line, free pit stop) names *time and capacity*: the
session, the context, the rhythm. A term lives in ONE family unless it
genuinely sits at the intersection of work and time — and an intersection
term (glory sweep is the instance) carries both provenances explicitly.
Extending a family along its own axis is encouraged and nearly free; a term
that borrows the other family's axis without an intersection is a metaphor
collision (precedent: **runway**, banned from the lens because cockpit owns
it).
_Provenance_: stated by Anak 2026-08-27 ("if we find the right abstraction
and give analogy to it, extending semantic space consistent with the
analogy is natural")
_Avoid_: mixing registers for flavour — the families are load-bearing, not
decoration

**Merge type**:
The classification of a merge by two questions — *what algebra does the
substrate permit?* and *where does truth live: text, structure, the live
world, or felt experience?* The type fixes three things: the resolution
operator, the evidence grammar (which level-2 diagram), and the decider.
The types: **set** (union) · **keyed** (per key, then revalidate
cross-file) · **derived** (regenerate, never hand-merge) · **sequence**
(renumber the unapplied; never rewrite the applied) · **verified-union**
(union, then canary each side's rules) · **ownership** (exactly-one
invariant: one wins, the other re-expressed through it) · **ontology**
(ruled on the concept graph; invisible to git) · **stateful** (verify the
world before applying; conflicts live between files and the live schema,
never as markers) · **experiential** (walk-off between running variants).
The layering law: *semantics chooses among resolutions; syntax defines
which resolutions exist.* Every type also names what git cannot surface
for it — a merge report without types systematically under-reports the
human-ruled band.
_Provenance_: coined 2026-08-28, forced by a measured case — Δ4's twelve
migrations showed zero git conflicts while the real conflict class
(world-vs-files) had no way to appear in the report
_Realization_: the typology section of the Conceptual Diff page; the
chain-merge delta docs are the first typed instances
_Avoid_: merge strategy (that is the branch-level plan a typing informs);
conflict type (git's narrower, text-only sense)

**Substrate algebra**:
The set of operations a substrate permits — and, as importantly, refuses —
which bounds what any intention can be expressed as on it. Semantics
chooses among expressible resolutions; the algebra defines expressibility;
no ruling, however correct, can be written down in an operation the
substrate refuses. The refusals are often the design: append-only is an
algebra with subtraction removed on purpose (ops_log by grants, the
migration sequence, usage_ledger), and the agent cage is an algebra imposed
on a role. A substrate's algebra also eats silently — the statusline
renderer's algebra does not preserve leading whitespace, so an indent that
existed only as spaces was an intention with no operation to carry it.
_Provenance_: borrowed (mathematics — an algebraic structure: operations
closed over a domain, with laws), narrowed to substrates
_Tradition_: algebra cares about which operations exist and what laws they
obey
_Where we depart_: we weight the REFUSED operations equally with the
permitted ones — in infrastructure, what cannot be expressed is usually
the security or integrity property
_Realization_: Merge type's classifying question one; the cage migrations'
grant structure; lens.md's indent-in-glyphs rule
_Avoid_: constraints, limitations (both cast the algebra as an obstacle —
it is constitutive, and often the point); API (a surface, not laws)

**Track walk**:
Pre-drive calibration: seeing a change whole — its territory, its
decisions, its sequence — before committing to drive it. The deliverable
is loaded judgment, not approval; a walked driver meets no surprises at
speed.
_Provenance_: borrowed (motorsport — drivers walk the circuit before
racing), narrowed to changes
_Realization_: the Track Walk page for the chain merge; G1's UI walk
_Avoid_: review (a review judges; a walk calibrates), preview

**Conceptual diff**:
The diff of two branches' concept maps: concepts as nodes, branches as
sides, and every relation an edge ruled on directly — NEW (dangling to no
counterpart) · COMPETING · SAME-CONCEPT-two-names · ADJACENT ·
invariant-touch. Verdicts (merge / keep-mine / take-theirs / investigate)
live on edges, because a merge decision is a decision about a relation.
INVESTIGATE descends the three-level stack: concepts ruled → structures as
evidence (in each viewpoint's grammar, all fired viewpoints included) →
raw code as the floor. An absent edge is a claim too.
_Provenance_: coined 2026-08-28 (Anak: "change can be viewed more
conceptually" — the sidebar example)
_Realization_: the Conceptual Diff page; the deep read constructs the two
real maps, and the graph is generated from them, never hand-composed
_Avoid_: semantic diff (existing tool-space term for AST-level diffing —
a different, text-adjacent thing), merge review

**Evidence grammar**:
The notation a claim's verification natively speaks: ER for schema, state
diagrams for lifecycles, C4 for boundaries, sequence diagrams for prove-it
traces, a prototype walk-off for experience. The grammar is chosen by what
the claim IS — detection passes pick it from the change itself, never
intuition — and a claim argued in the wrong grammar hides exactly what its
right grammar would show.
_Provenance_: coined 2026-08-28, extending the evidence-with-sequence rule
(2026-08-27)
_Realization_: Merge type's evidence column; the viewpoint passes and
evidence clusters of the Conceptual Diff page
_Avoid_: diagram type (a grammar includes non-diagrams: running
prototypes, canary traces)

**Admission criteria**:
The machine-checkable conditions a Change must meet to land, written
BEFORE any work starts — commands and their expected lines, never
readings. A criterion that could not run reports ABSENT, never a silent
pass; absent and zero stay different facts. The human's role shrinks to
reading verdicts and deciding, which is the point.
_Provenance_: coined within the #78 change-centric trial, which keeps
ownership of the wider Change vocabulary — this entry records the piece
the chain-merge exercised
_Realization_: docs/record/deltas/chain-merge/ · the admit.sh design ·
the `SUMMARY <name> <p>/<t>` contract
_Avoid_: acceptance criteria (agile's human-judged, user-story sense),
definition of done

**Changework**:
Work organized as reviewable Changes rather than task lists: each Change
carries its deltas (the documents of what moves and why), its admission
criteria (machine-checkable, written before work), and a landing decision
a person makes on verdicts. The short name for what has been called
"Change-driven work decomposition" — coined because the long form kept
being forgotten, and a name nobody can recall governs nothing.
_Provenance_: coined (compound of ordinary words; BPM/ITIL searched first —
their "change management" governs production changes and would import
approval-board connotations, hence its place in _Avoid_).
_Realization_: the #78 trial (which keeps ownership of the wider
vocabulary; its open question — where authoritative Change state lives —
is unresolved and this entry does not resolve it); the chain merge as the
first full instance (docs/record/deltas/chain-merge/, admit.sh); #71's
genus. NO standardized contract or permissions yet — who opens, who
admits, what a delta must contain are precedent, not rule; said here so
the entry cannot be read as claiming otherwise.
_Avoid_: change management (ITIL's production-governance sense), task
decomposition (loses the review-and-land shape)

**Charter**:
The rules document that binds every run of a skill — its SKILL.md read as
constitution, not documentation: a run that contradicts its charter is
wrong, not merely undocumented. Charters grow mainly by armoring (below),
so a charter is also the accumulated scar record of what its skill got
wrong.
_Provenance_: borrowed (project management — PMBOK's project charter, "a
document that formally authorizes… and defines the purpose, authority,
and scope").
_Where we depart_: ours binds behavior PER RUN, not just authorization at
inception; and it is living — amended by gated walks, never frozen.
_Realization_: every `.claude/skills/*/SKILL.md`; the phrase "armored into
the charter" across the 2026-08 records.
_Avoid_: documentation, README (both imply describing; a charter
prescribes), spec (the product's word)

**Armor** *(verb)*:
To convert a rule agreed in conversation into charter text, so it binds
every future run instead of depending on anyone's memory — usually
scar-first: the rule enters with the caught failure that forced it, named
and dated. "Armored" is the difference between a lesson and a law.
_Provenance_: coined (house metaphor; security's "hardening" is the
nearest tradition and is what _Avoid_ displaces — hardening resists
attack, armoring resists FORGETTING).
_Realization_: the full-viewpoint roster ("why this station is armored"),
the visual-algebra law, the cold-reader rule, the mandatory render — each
a conversation-catch that became charter text within hours.
_Avoid_: hardening (wrong threat model), document/record (a record is
dated history; armor is rule-shaped)

**Plan grammar** *(captured-open — instances exist, nothing built; the
tug points at #86)*:
The one composition grammar plans are written in at two tiers — product
chains (plan_lines + stops) and skill planners (mode(subject) → …, one
gate) — currently two notations of one unwritten shape. Owed to #86's
firing; this entry exists so the loop stays open, not to design it early.
_Realization_: the chain runtime; both skill planners' plan-lines; the
#86 constraint comment (2026-08-29).

**Karant (identity statement)**:
Karant is workflow-runtime infrastructure for HITL workflow creation.
One sentence, held here because register decisions hang from it: the
founding "software factory" analogy predates this identity, and every
factory-register word is audited against this line (the line→workflow
sweep was instance one). Product vocabulary stays owned by
PHASE-1/FACTORY.md — this entry is the root, not a restatement.
_Provenance_: the sponsor's own phrasing, 2026-08-29.

**Intelligent unit**:
Anything that pairs an LLM — the thinking unit — with infrastructure and a
pattern, treated as a black box behind a contract: a bare prompt, an agent with
a harness, or an orchestrator running many agents. Two units are
**interchangeable at a station** when they pass the same admission criteria at
comparable cost, which is what makes the layer rentable rather than built.
Two degenerations keep the algebra whole: agents ≤ 1 with a null pattern IS a
single agent, and a NULL UNIT is a deterministic station — never spend an LLM
where a script suffices.
The invariant is four-part, and "expected output" is not enough of it:
**admission criteria** (LLM units emit distributions, not values, so the
contract must be machine-checkable) · **handoff** (what context the unit
consumes and emits — F8, where the second workflow showed no trace of the
first, is what this clause is made of) · **residency** (does it run where the
code and the secrets live) · **cost**.
The strategy it implies is **search-select**: rent and compare rather than
build, because the intelligence layer is the fastest-moving and most
capital-intensive one. What makes the comparison possible is a bench, and the
bench is the owned asset — real targets, the check suites as the oracle,
`usage_ledger` as the accountant.
_Provenance_: coined (Anak, 2026-08-30)
_Realization_: `ai_settings` + `src/lib/ai/catalogue.ts` — per-org model choice
is this idea one level down, at "model" rather than "model + infra + pattern";
the plugin landing rail, whose line names stations and never tools
_Avoid_: agent (names one form), model (names only the thinking unit),
orchestrator (names one pattern), AI (names nothing)

**Knot**:
A set of work items each of which is downstream of itself, so no item is the
weakest link and Theory of Constraints' "elevate the constraint" has no place
to start. A knot is resolved by cutting, never by ranking.
_Tradition_: graph theory — a **strongly connected component**. Condensing each
knot to a single node always yields an acyclic graph, so the ordering was never
the hard part; choosing the cut inside the knot is.
_Realization_: the DSL bounds what can be built while building is what reveals
the DSL's gaps; a merge waits on Changework while Changework waits on the
evidence that only merges produce.
_Avoid_: blocker (names one edge), deadlock (implies nothing can proceed — a
knot is always cuttable), circular dependency (the import-graph sense)

**Bootstrap cut**:
The move that resolves a knot: run ONE instance crudely — by hand, outside the
process it is meant to establish — so the evidence the cycle was waiting for
exists. The crude instance is not debt to be apologised for; it is the cut.
_Provenance_: coined ("degenerate" is already this register's word — a chain of
one is the chain's degenerate form)
_Realization_: the Changework contract, written by hand and applied
RETROACTIVELY to a merge that had already happened (2026-08-29); the plugin
landing rail, escaping the five-place workflow registration by running as a
guest line (2026-08-30)
_Avoid_: workaround (implies the process was right and got dodged), MVP, spike

**Provenance archaeology**:
Establishing who introduced a thing, when, and against what pain — from the
record rather than from memory: commits, `git log -S`, migration headers, issue
history. Its verdict may contradict the acting party's own account, which is
the whole reason to run it.
_Provenance_: coined (archaeology's ordinary sense, narrowed to the
version-control record)
_Realization_: the walkable/guest workflow tiers, where it found the agent's
framing was post-hoc rather than designed; `runStation`'s failing check, where
it REVERSED a finding the agent had already reported — the check was born green
on 2026-08-19 and orphaned by a refactor the next day, so the safeguard was
never missing; the Factory V1 deletion, where it found the only writer of
`run_gates` and the dormancy date. Attribution method worth keeping: run the
same suite on the parent branch before blaming the change in hand.
_Avoid_: blame (git's word, and it names a mechanism not a practice), root
cause analysis (that asks why a fault happened; this asks who decided, and
against what)

**Handback**:
What an intelligent unit returns when it finishes: its result, its evidence,
and what it could not do. Pairs with **handoff** — a handoff goes SIDEWAYS,
from one workflow to the next; a handback goes UP, to whoever dispatched the
unit. Coined because "report" was carrying four jobs at once (a suite's
output, an agent's return, a published page, an admission record) and the
middle one had no word.
_Provenance_: coined 2026-08-31, at the sponsor's observation that the report
semantic was crowded
_Realization_: the six subagent returns of 2026-08-31 — each carried a result,
the commands it ran, and (in three cases) something it refused to do and why.
_Avoid_: report (reserved for the published human-facing artifact), output
(a suite's), findings (this glossary's H·n / F·n)

**Push**:
The sponsor's deliberate elevation of an item above where the ordering placed
it — taken WITH the ordering's objection on the record rather than erased.
Subordination is a recommendation, never a law; what makes a push different
from an override is that the disagreement survives it, so a later reader can
see both what was advised and what was chosen.
_Provenance_: coined 2026-08-31 (the racing register's own word — the sponsor
already pushes for a record inside a fixed race; this is the same act applied
to a queue)
_Realization_: #93's structural fix, pushed to now against an ordering that
placed it after the delivery pin, 2026-08-31.
_Avoid_: override (erases the objection), escalate (implies someone above),
expedite

**Gap**:
Something missing that should exist. Gaps become visible in two ways, and the
difference decides who can find them: **judged** — noticed by someone with
product sense registering an absence, often before they can say why; and
**derived** — falling out of structural analysis, where mapping a thing exposes
what it lacks. Both belong in ONE list; only the derived kind is delegable,
which is why the person who supplies judgment cannot be relieved of detection,
only of ordering.
_Provenance_: coined (the ordinary word, narrowed to the detection-mode
distinction — the distinction is the content, not the noun)
_Realization_: judged, 2026-08-30 — "that arrow doesn't hold any meaning";
"is this what I want?"; "why does V1 still exist". Derived, same day — no
registry for workflows executed outside Karant; `thread.ts` still inferring the
machine from gate rows after 0069 replaced that inference; Factory V2 owning no
table of its own; `v1-attach` reached by V2 despite its name.
_Refusals recorded with it_ (the "what earns a term" rule working in the
negative): **cycle-analysis** — a `_Collision_`, since Knot names the condition
and Bootstrap cut names the move, and a word for applying two words is
vocabulary about vocabulary. **vibe coding** — refused as a borrow whose source
definition (Karpathy, 2025: accept generated code without reading it) is
contradicted by the observed behaviour it would name; the role itself already
has Sponsor, deliberately narrow, and is left that way.
A SECOND AXIS, added 2026-08-31: **recurrence**. A gap captured more than
once is not a gap being ignored — it is evidence that WHAT WAS CAPTURED IS A
SYMPTOM rather than the cause. The response to a recurring gap is therefore
not to close it harder but to ask what it is downstream of. The felt signal
that this is happening is that the gap NAGS; the detectable fact is that it
recurs, and the fact is what the file records.
_Avoid_: finding (this glossary's H·n / F·n — a FILED, numbered nonconformity
from a walk report; a gap may become one, but most gaps are noticed outside any
walk), bug, todo, tech debt
**Radio call**:
A compressed spoken phrase that triggers a defined computation, answered
from live instruments: "do we have a free pit stop?" (slack affordability
+ pace re-pricing), "have you checked concord?" (the two-layer audit). A
question in, a numbers-backed verdict out — vocabulary doing the work of
infrastructure.
_Provenance_: borrowed (motorsport radio), narrowed to instrument-answered
queries
_Avoid_: command (a call asks; it does not instruct), slash command (a
skill invocation is typed and procedural; a radio call is speech)

**Decision surface**:
An interface shaped so a human can absorb ONE kind of question and answer
it at minimum cost. A surface's type is fixed by four axes: the **question
shape** · the **evidence grammar** that digests best · the **answer
alphabet** (what a reply IS) · the **cadence**. The law, concord's sibling:
**the decision chooses the surface the way the claim chooses the
notation** — every mismatch we have paid for was a type error here (a
spend verdict living on an instrument; a board item stored on no surface).
One artifact may host several types in zones, provided the zones keep
their grammars distinct. **Medium is orthogonal to type** (2026-08-29): a
surface's type fixes its axes; its MEDIUM — published page, live board,
chat reply tail, terminal wizard, tracker issue — is a separate, later
choice, and the law gains a clause: the decision chooses the type; the
DECIDER'S SITUATION chooses the medium (where their hands are, sync vs
async, whether the answer must land as structured data as it is spoken).
Every surface before this date happened to be rendered; the wizard-run UI
walk and the asks-on-you reply tail are the first named non-rendered
instances — and a wizard medium is born on the code rung of the maturity
ladder: capturable, replayable, a transcription away from a line's stop.
_Provenance_: coined in-house — #71's "Decision Surfaces" (chat-first, the
solver-showcase) adopted as the genus name and generalized 2026-08-28;
the axes by the merge-type method
_Realization_: the ten types as instantiated today — **instrument**
(silence is the common answer; statusline, pace panel) · **board** (pick a
move; Move Board, frontier) · **verdict ledger** (one word; admit report)
· **delta surface** (rulings on relations; track walk, conceptual diff,
the /before-after family) · **consent gate** (per-item veto; intake
confirms, S-stops) · **mirror** (did you understand me; the rephrase
protocol, vision mocks) · **bench** (judgment from the hands; walk-offs,
the UI walk) · **calibration tap** (marks whose consumer is the
instrument layer; /felt, turn-banking) · **armed decision** (conditions
decided now, fired later; tripwires, escape hatches) · **forum**
(multi-party ruling; issue discussions). The list is a current reading,
not a closed set.
_Collision_: **Decision point** (0060) is a LOCATION in a line where a
decision sits; a decision surface is the INTERFACE that carries one to a
person. A point needs a surface; they are not the same thing.
_Avoid_: dashboard (conflates instrument with board and ledger — the
exact zones this term exists to separate), UI, form (both name the
substrate, not the decision shape)

**Chain**:
"One request walked across several workflows, in order. A chain runs on
its own between stops and waits for a person at every decision." (the
merged runtime's own lede, quoted). The invariant that keeps the two
machines one: **a chain of one IS a V2 run** (0070) — the single-run case
is the chain's degenerate form, never a separate thing.
_Provenance_: adopted (Nordize's chain runtime, 2026-08-28 merge —
definition quoted verbatim, per the borrow-or-coin rule applied to an
in-team source)
_Realization_: `run_chains` (0065) · `chain-*.ts` · `/chains`

**Stop**:
Where the chain's machine halts because a person owes a decision — the V2
machine's counterpart of the Factory's gate (FACTORY.md §17: "stops rather
than gates"). The walk decides WHETHER a person is owed a stop; "a walk
that stopped BEFORE would hand somebody a decision" not yet ready to make.
_Provenance_: adopted (same source); §17 had half-adopted it since
2026-08-09
_Collision_: **gate** — the documents machine's eight human gates, opened
by a person against `run_gates` (the cage with no escape clause). A gate
is AUTHORITY enforced by a table; a stop is a HALT owed to a person. The
merge's S1–S4 borrowed "stop" for its own halts — same sense, other scale.
_Avoid_: pause, block (a stop is owed and expected; a block is an
impediment)

**Walk**:
What a chain does between stops: the pure decision of WHICH station runs
next and WHETHER a person is owed a stop afterwards — kept importless in
`chain-walk.ts` because "a test that costs money is a test nobody runs
twice."
_Provenance_: adopted (same source)
_Collision_: the racing/RPG registers hold **track walk** (pre-drive
calibration) and the G1 **walks** (a human exercising a surface). The
chain's walk is the MACHINE moving; the others are a PERSON looking. The
sentence disambiguates; the bare word near "chain" means the machine's.

**Obligation**:
What the request obliges, **quoted verbatim from the prompt** — station
0's paid extraction, which becomes the closing report's checklist: *which
of the things asked for did this chain actually reach?* The discipline in
one line, his voice kept: **"A finished line is not a delivered
obligation."** — never-claim-completion, stated from the runtime's side.
_Provenance_: adopted (same source); the verbatim-or-refused rule is
0048/0065's
_Avoid_: requirement (v2-requirements' artifact — same discipline,
different object: a requirement traces a clause; an obligation traces the
PROMPT)

**Concord**:
Long form: the conceptual visual coordination formula. A dynamic page's
agreement of parts, at two layers, audited in that order. **Conceptual
concord**: the page's concepts form a semantic map — defined-by, same
concept re-displayed, rate-or-ordering-of, merely adjacent — and the visual
arrangement must be isomorphic to it (derived looks derived; same never
wears two encodings; different never share one; no layout claims a relation
the map lacks). **Numeric concord**: one fact model, derivations stated
once, every element a named projection at a declared scale — the four
invariants **same head · same read · one number · at scale**, each earned by
a caught defect. Map and math are derived **ad hoc per page type**; what
generalizes is the obligation to have them. The review pointer — *"have you
checked concord?"* — means: reconstruct the concept map the arrangement
claims, check it against the real one, then trace every element to the
computation. Numeric concord applies to pages that re-render; conceptual
concord applies wherever a visual algebra exists — every figure-bearing
page, one-shot included. (The one-shot exemption was Concord's birthplace
boundary, drawn at the Move Board; the landed Chain Rehearsal page broke
the class on a one-shot page, 2026-08-28, and the exemption fell with it.)
_Provenance_: coined 2026-08-27 (Anak's coordination formula + the
"conceptual" sharpening; invariants from four Move Board defects + the
cockpit's independent convergence; the word chosen for "agreement of parts")
_Realization_: explain-visually SKILL.md ("Concord"); the Move Board's
concept map in lens.md is the reference instance; skill extraction armed as
tripwire #82
_Avoid_: coherence, consistency, sync (ambient meanings would blur the
two-layer audit); framework, design system (imply centralized formulas —
this is a stance, not machinery)

**Visual algebra**:
The encoding system a page declares before drawing: a small set of visual
encodings (colors, strokes, dash patterns) mapped to meaning-classes, under
one balance — the mark side and the meaning side of the page form an
equation. A meaning-class wears exactly one encoding; an encoding carries
exactly one meaning-class; every mark is redeemable against the declared
map, so nothing stands unaccounted on either side. The legend is the
algebra's published form — publishing it is what turns styling into a
contract — and conceptual concord is the audit of marks against it. It
exists the moment any encoding is used; the only choice is declared or
improvised. Not numeric: quantity belongs to numeric concord, a separate
equation (displayed quantity ↔ computed fact) owed only by pages that
project numbers.
_Provenance_: coined 2026-08-28 (Anak, after the third legend/mark
disagreement of its class — the landed Chain Rehearsal page wore one defect
family in two colors and a held control in the defect color). "Algebra" in
its root sense — al-jabr, the restoration that balances an equation's two
sides: here the marks drawn and the meanings declared. An algebra OVER the
visual grammar: the grammar supplies what can be drawn; the algebra is the
balance imposed on what the page actually draws.
_Tradition_: grammar of graphics — Wilkinson's scales ("a function that
maps a set of data values to a set of aesthetic values"), Bertin's visual
variables.
_Where we depart_: the domain is meaning-classes (defect, held control,
reference truth), not data values; the laws are bidirectional uniqueness
plus closure; the map is a reader-facing contract, not an internal
rendering step.
_Collision_: Concord — the algebra is the OBJECT; conceptual concord is the
AUDIT against it. Evidence grammar chooses which diagram fires; the algebra
governs the marks inside any of them.
_Avoid_: palette, color scheme (aesthetics without laws); legend (the
rendered artifact, not the system)

**One door** carries two altitudes, both canonical: ADR-0006's (one
caller-agnostic module, many transports — the API's shape) and the skill
front door's (`/work-graph`, `/semantic-alignment`: a bare invocation
carries a situation, a planner routes it to modes — the caller never needs
interior knowledge). Both inherit the same core: nothing bypasses the
module, and the door does not require the caller to know the interior.

**Held · Finding (H·n / F·n)**:
The two classes a walk report sorts its observations into. **Held**: a
control, link, or behavior that worked as designed when exercised — a
conformity observation, never a promise. **Finding**: a defect or gap the
walk exposed — a nonconformity, filed where rulings can land on it.
Numbered per report (H1…, F1…) so any surface — page, issue, comment —
cites one by key; a surface using the prefixes defines them where they
first appear.
_Provenance_: narrowed borrow from auditing — ISO 19011's audit findings
("results of the evaluation of the collected audit evidence against audit
criteria… can indicate conformity or nonconformity"). We split the word:
"finding" keeps only nonconformity; conformity takes "held" (the
engineer's "the control held").
_Realization_: the chain rehearsal's ledger (H1–H7 · F1–F12,
`~/.claude/cockpit/rehearsal/findings.md`), Nordize/karant#87, the
rehearsal and Night Shift pages' legends.
_Collision_: Verdict — taken by intake's four-way classification; a walk
observation is never a "verdict". Defect records (`defect-checks`) are the
product's client-corpus objects, not walk observations. `buildability.ts`
already uses "finding" in exactly this narrowed sense.
_Avoid_: verdict (taken), issue (the tracker word), pass/fail (a walk is
not a test suite)

**Out-of-band**:
A fact that reaches the system through a channel it cannot observe —
typically one human relaying another ("Nordize told me he finished #84"),
or a change in a world the agent has no credential for ("I added credit").
An out-of-band arrival enters as a **claim, never a fact**: it is verified
against in-band evidence (the tracker, the rows, a command) before
anything builds on it, and the verification is reported with the evidence
named. Recurring out-of-band traffic is a standing signal to build the
channel in-band — the relay is a bridge, not an architecture.
_Provenance_: narrowed borrow from telecommunications — out-of-band
signaling, "transmitted over a channel separate from that used for the
primary data" (the SS7 tradition; security's out-of-band management is
the same idea).
_Where we depart_: the tradition names only the channel; we attach the
epistemics — claim-not-fact on arrival, verify-then-build, and the
in-banding pressure. Distrust is not the point; verification is —
out-of-band facts are often true and vital.
_Realization_: the Nordize relay of #84/#85 (2026-08-28 — verified against
the issues' own comments before anything moved), the OpenRouter top-up
(verified by resuming the walk). The standing instance of in-banding
pressure: getting Nordize onto the work-graph.
_Avoid_: hearsay (imports legal dismissiveness), side-channel (a security
term for LEAKS — an out-of-band channel is legitimate), offline (means
something else entirely)

**Proof-shaped note** *(captured open, 2026-08-29 — the form is not yet
standardized; no rule binds it; this entry exists to keep the loop open)*:
A judgment recorded with its derivation visible — claim · grounds (the
rows, commands, or quotes it rests on) · qualifier (how strongly it is
held: CONFIRMED, PLAUSIBLE, undecidable) · open obligations (what would
settle it, named) — so that a later reasoning agent, possibly a smarter
one, can re-open and re-derive it instead of re-trusting it. The structure
buys substitutability of reasoners: verification is cheaper than
generation, but only if the derivation was recorded.
_Provenance_: Anak, 2026-08-29, from the proof/narrative continuum
discussion — mathematical proof as the exact-balance limit, narrative
persuasion as the observer-weighted continuum.
_Tradition_: Toulmin's argument model (claim · grounds · warrant ·
qualifier · rebuttal); proof-carrying code (Necula) for the cheap-verifier
asymmetry.
_Realization (proto-instances)_: the findings ledger's F-entries (each
names its rows); PENDING chips turned only by commands; F8's open lemma
("candidate causes a/b, the disambiguating log does not exist");
PLAUSIBLE/CONFIRMED verdicts; recorded ambiguity.
_Avoid_: proof (claims machine-checkability this does not have)

**Narrative borrow** *(captured open, 2026-08-29 — same status)*:
An analogy used as a load-bearing abstraction: it transmits structure by
recruiting the reader's existing knowledge rather than stating the
structure — which is why it aligns two reasoning agents cheaply, and why
it fails precisely: the UNMAPPED parts of the source complete themselves
into the target anyway. A load-bearing analogy therefore owes
`_Where we depart_` exactly as a borrowed word does.
_Tradition_: Gentner's structure-mapping (analogy maps relations, not
attributes).
_Realization_: the racing and RPG registers (the two-registers rule is
this entry's existing enforcement), al-jabr, out-of-band.
_Avoid_: metaphor (decorative connotation; these are instruments)

**Captured open**:
An entry admitted to this file BEFORE its concept is finished, marked so
in its first line, to install a standing bias: this file loads every
session, so an open-marked entry is an open loop the next reasoning pass
carries whether it chose to or not. The status line is mandatory and
honest — what exists is named, what does not is stated; closing the loop
(standardizing, binding a rule) is a later, separate act.
_Provenance_: narrowed borrow from psychology — the Zeigarnik effect
(Zeigarnik 1927: interrupted tasks are retained better than completed
ones). We narrow by making the retention MECHANICAL: the "memory" is
literal context injection at session start, not human recall.
_Collision_: Tripwire — the tracker-tier open loop (an armed condition
filed as an issue); captured-open is the glossary tier of the same move.
_Realization_: Proof-shaped note and Narrative borrow, above — both
admitted this way, self-instancing.
_Avoid_: draft (implies unfinished WRITING; the writing is finished, the
concept is open), placeholder (implies nothing is there)

**Priming**:
The deliberate configuration of the state a reasoning agent's thinking
operates in, by installing priors: the persistent half is this file
(re-injected every session — each accepted entry is a durable write to the
agent's operating state), the transient half is the conversation. The
highest-leverage primes are theory citations — a name like "Toulmin" or
"structure-mapping" imports an entire pre-verified structure at the cost
of two words — and the practice this file embodies is priming engineering:
curating vocabulary IS configuring the substrate the collaborator thinks
in.
_Provenance_: narrowed borrow from cognitive psychology — priming:
exposure to one stimulus influences the response to a later one, without
conscious guidance. We narrow twice: the exposure is DELIBERATE and
DURABLE (a ratified file, not an incident), and the subject is a reasoning
agent whose "memory" is mechanical context injection. Chosen over "state
of mind" (vague, mood-flavored) at the sponsor's naming gate, 2026-08-29.
_Collision_: Captured open and Narrative borrow are priming INSTRUMENTS —
the open-loop prime and the analogy prime; this entry is the genus of the
mechanism. Out-of-band's epistemics govern what may become a prime:
claims verify before they configure anything.
_Where we depart (from LLM-discourse "priming")_: not per-request
prompting — a prompt primes one exchange; this is the standing,
version-controlled state that every exchange begins from.
_Realization_: CONTEXT.md itself; every _Tradition_ line; the three
captured-open loops of 2026-08-29.
_Avoid_: state of mind (the rejected name), prompting (per-request, not
standing), context (fatally overloaded here)

**Binding constraint**:
The one bound that is actually limiting progress right now. **An improvement
anywhere else is an illusion** — it buys nothing, and it reads as progress,
which is why it is worth naming rather than assuming.
_Provenance_: borrowed (Goldratt, theory of constraints: identify the
constraint, exploit it, subordinate everything to it, elevate it, repeat).
_Where we depart_: Goldratt's constraint is a station in a physical line with a
measurable throughput. Ours is usually a **capability bound** (**Working set**,
**Reach**, clearance, spend) and often has no unit — so identification is a
judgement, argued and recorded, rather than a measurement. The rule survives the
weakening: even a judged constraint makes every other improvement suspect.
_Realization_: named 2026-09-13 — **one body does everything and nothing
verifies it independently.** Every failure of that session routes through it:
eleven precondition errors, all caught by the sponsor and none by the agent.
And it explains three verdicts that were correct without being able to say why:
the memory, graph and data-platform recons all ended in *rent nothing yet*
because each would have elevated a NON-binding constraint — recall, traversal
cost, write volume — none of which was limiting anything.
_Note_: it moves. The rule is to re-identify it, not to remember it; a
constraint held in memory is the same failure as a lane held in the head.
_Avoid_: bottleneck (implies throughput and a queue), priority (a ranking, not
a limit), blocker (names a stopped item, not the system's limit)

**Economies of scope**:
Two capabilities that looked like separate builds turn out to share a
primitive, so building the shared thing first makes the second a CONFIGURATION
rather than a build. The tell is the one worth naming: **two work-items are the
same build if they demand the SAME primitive** — not a similar one, the same
one.
_Provenance_: borrowed (economics — producing two goods jointly costs less than
producing them separately, because they share inputs. Distinct from economies
of SCALE, which is more of one thing; the everyday word "reuse" keeps missing
that distinction, which is why the borrow earns its place).
_Where we depart_: the economics describes joint production as a FACT observed
after the fact. **We use it as an ORDERING PRINCIPLE** — sequence the work so
the shared input is built first — and that turns it into something falsifiable:
**if capability N+1 needs new machinery rather than a configuration, the shared
input was wrong.** A fact cannot be wrong; an ordering principle can, and that
is the whole reason to hold it this way.
_Realization_: five instances in one session, 2026-09-13 — the FEED turned out
to be S2's body plus a registry that already existed plus the record plus one
widened CHECK · the EXPERIMENT HARNESS and the executor are one build
(`run-registered-act`) · TRIPWIRE, trial criterion, subscription and cadence
detector are one evaluator with four configurations · the GRAPH is a projection
of `record_events` and not a second store · `path` and `landed` are the stop
sandwich and needed no new closing mode. Four of the five converge on one
primitive, which is the **Vocabulary problem** appearing in the WORK rather
than in the filing: one thing wearing five names.
_Collision_: not **Confluence**, though they meet. Confluence is about branches
that MERGE — and merging is the evidence; this entry is about the shared
structure that MAKES them merge. Confluence detects, scope explains.
_Note_: the inverse is the warning, and it is the expensive direction. Two
items that share a primitive and are built separately produce two
implementations that drift. The four-way convergence above is currently
UNBUILT, so the drift has not happened — it is exactly what would happen if the
feed, the tripwire evaluator and the trial runner were each built alone.
_Avoid_: reuse (names the artifact, not the joint production, and says nothing
about ORDER), DRY (about code duplication, not about capability structure),
synergy

**Maturity ladder**:
Implementations of one thing arranged by rung — for a workflow: text
(prompt-driven; flexible, unpredictable) < code (semantics pinned by
syntax; testable) < code + infra (enforced by tables, gates, schedulers) —
where climbing is licensed by PROVEN STILLNESS, never by ambition:
promotion fires on a tripwire over measurable stability (#88 is the
template), and the ladder keeps a demotion edge — an implementation that
keeps needing exceptions steps back down and re-observes. The genus earned
its term by its own rule: five rungs-climbs in one day, each an instance.
_Provenance_: Anak, 2026-08-28/29, generalizing the DSL question ("keep
the workflow implementation semantic within the expressible syntax").
_Realization_: workflows (skills → DSL → chain runtime; #86); tripwire
evaluation (memory → predicates → render cadence; #89); storage
durability (docs/agents/storage.md §2b); condition classes (#89); and
abstraction itself (instances → terms → laws — this file's whole practice).
_Avoid_: levels (no promotion discipline implied), tech-debt framing (the
lower rungs are not debt — text is the CORRECT rung for a still-moving
workflow)
_Amendment (floor-raising + climb-ratio, ratified 2026-09-08)_: a rung may
become the FLOOR for new instances of a kind only when the climb to it is
MACHINERY (a paved road — template, module, platform layer) AND each new
instance passes a sameness-with-Delta check against the proven class; class
precedent alone never raises a floor — that is the unearned climb
institutionalized. Every climb records its ratio (`earned_by`): the
characteristics in the causal path of the passed checks — ratio decidendi,
not obiter; each recorded as an evidence requirement ("demonstrate X under
Y"), never a surface trait, so the profile stays a test rather than a
costume. An inherited-floor fall-through means the class profile named wrong
or missing axes, and the casualty feeds back into it.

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
The unit of graph change — one move of an issue's state. A label added or
removed is how a transition is PERFORMED and PROJECTED on GitHub today, and
that is not the same fact: the label is a projection, so anything reading it
binds to the projection's **Attachment point** rather than to the state's.
Richer event vocabulary (what a webhook carries, ping semantics) is reserved
for #46.
_Amended 2026-09-18_ (Anak): this read "one label added or removed" — defining
the transition AS its projection. Corrected because the signal-layer design
turns on the difference; #25 §1's settlement is unchanged, only its altitude.
_Realization_: GitHub labels, validated by the A4 "exactly one owner-state"
rule in `docs/agents/issue-labels.md`. There is no DECLARED state machine — the
legal transitions live in prose, so no transition can be illegal against them.
The factory has the counterpart Karant lacks here: 29 decision points declared
as `<line>.<decision>`, kept in step by guards.
_Avoid_: event, update; label change (the projection, not the move)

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

: set up, schedule, plan for

**Migration trigger**:
One of the four tripwires on the substrate decision; the conditions live in
ADR-0001.

**Dogfood**:
Using the tool on its own real work as the stabilization evidence — feeding
the tripwires is the point, not a side effect (ADR-0003's phase boundary runs
on it).
_Avoid_: testing, trialing

**Coupling taxonomy**:
The dimensions along which two parts can depend on each other, so that
"decoupled" names something checkable instead of a mood. Four: **space** (the
parties know each other's identity or address), **time** (both must be
participating at the same moment), **synchronization** (one blocks the other's
main flow), and **format** (they must agree on message shape). A broker removes
the first three and narrows the fourth. It removes none of the fifth thing,
which is not on the list and cannot be: **semantic** dependence — the consumer
still has to understand what the producer MEANT.
_Provenance_: borrowed (Eugster, Felber, Guerraoui & Kermarrec, "The Many Faces
of Publish/Subscribe", ACM Computing Surveys 2003 — space, time and
synchronization decoupling), at Anak's 2026-09-18 observation that coupling has
TYPES and naming them would strengthen the space. Format is the fourth
dimension the integration literature treats separately.
_Where we depart_: we add [[Phase coupling]], which sits ASKEW of the three —
it is about what WAKES a consumer, and a pull-based subscriber is time-decoupled
and phase-uncoupled at once. And we name the semantic residue explicitly,
because "put a broker in" reads as solving routing when it only solves
delivery.
_Collision_: the 1974 Stevens/Myers/Constantine ladder (content · common ·
external · control · stamp · data) is MODULE coupling inside one program —
same word, wrong altitude. Borrowing it here would import the wrong structure.
_Avoid_: decoupled (a claim with no dimension named); loose coupling

**Integration event**:
An event published ACROSS a boundary, as against a **domain event**, which stays
inside the part that raised it. The distinction is what makes a bus finite: not
everything that happens is published, so the feed carries decisions and
completions rather than every internal step.
_Provenance_: borrowed (domain-driven design), from the AI-in-Finance talk Anak
scouted 2026-09-18 — `Transaction Created` local, `Transaction Approved` /
`Payment Failed` published.
_Realization_: settles FACTORY #174's first open question, which asked whether a
subscriber fires on every station, every line-end, or only a decision. A station
finishing is a domain event; a LINE ending or a DECISION landing is an
integration event. A principled cut rather than a volume-and-cost guess —
PROPOSED 2026-09-18, not yet ruled on.
_Avoid_: event (the genus); webhook (a transport)

**Phase coupling**:
Whether an observer's sample times are driven by the emitter's event times, or
run free. A COUPLED observer is woken by the emission — zero phase error, and
cost paid only when something happened. An UNCOUPLED observer keeps its own
clock: latency uniform across its interval, cost paid every tick, and
transitions arriving faster than the tick ALIAS — two changes read as one, or
as none. Gives `docs/loops/INVARIANTS.md`'s transition/cadence column its
reason: a transition gate is a coupled observer, a cadence gate an uncoupled
one.
_Provenance_: borrowed (signal processing — phase error and aliasing between a
signal and its sampler), at Anak's framing 2026-09-18: "a detection cadence
off-beat with the emission cadence".
_Tradition_ (derivation chain): Nyquist–Shannon sampling -> aliasing -> the
hardware interrupt-vs-polling choice, where the same distinction stops being a
limit and becomes a design decision.
_Where we depart_: sampling theory is about fidelity of a reconstructed signal;
we also care about the COST asymmetry — an uncoupled observer pays on every
tick whether or not anything happened, which has no analogue there. And an
uncoupled observer is kept ON PURPOSE as an audit, since a checker that shares
fate with the checked is no checker — so "uncoupled" is not simply the worse
choice, which is the inference the borrowed word would otherwise carry.
_Avoid_: push vs poll (the mechanism, not the property); latency (a symptom of
it); real-time (a guarantee neither side makes)

## Verification

**Confluence**:
A decision procedure is confluent when its outcome does not depend on the ORDER
its candidates arrive in — if two evaluation paths diverge, both can be brought
back to the same result. Unsoundness shows as **first-candidate bias**: the
verdict tracked the order rather than the criteria.
_Provenance_: borrowed (term rewriting — the Church–Rosser property, 1936: if a
term can be reduced two ways, both reductions can be brought back together).
_Tradition_ (derivation chain): Church–Rosser -> rewriting theory's confluence
and strong normalization -> Wolfram's **causal invariance**, *"all possible
paths yield the isomorphic causal graphs… every branch must eventually merge"*,
which is a recent special case. The older name is canonical here because it
carries no contested physics, and Anak found it by refusing the newer one.
_Where we depart_: rewriting PROVES confluence over a formal system. Ours is a
TEST, not a theorem — shuffle the candidate order and see whether the binding
survives. A pass is evidence on that shuffle and nothing more (**Semantic
conformance**).
_Realization_: the trial cascade in `docs/record/capability-trials.jsonl`
(screen -> probe -> trial -> bind) — a screen is confluent iff shuffling the
candidate list leaves the binding unchanged. **The first recorded instance is a
FAILURE: the memory screen of 2026-09-13 anchored on "NotebookLM alternative",
never reached Cognee, and the second pass found Cognee the closest fit to the
stated destination. Order changed the outcome.** Also: two bodies doing
independent work in different orders must land the same causal structure in
`record_events` — if they do not, the work was not independent, which is what
`prev_seq` was reaching for without a name.
_Note (why one traversal is structurally insufficient — added 2026-09-13)_:
confluence is order-INDEPENDENCE within one procedure; it says nothing about
whether that procedure reaches everything worth reaching. For that, Wolfram's
**ruliad** — the entangled limit of all possible computations by all possible
rules — carries the structural claim: **no single rule yields the whole space,
and a BOUNDED OBSERVER SAMPLES IT**, so what is found depends on which sampling
was run. Anak, 2026-09-13, against an earlier refusal of mine that called the
ruliad zero-purchase; the refusal was wrong and the withdrawal is recorded
here.
**Both halves bind, and the second is the one that gets dropped.** The ruliad
names the space AND proves it cannot be enumerated: the pair space of
(structure x algorithm x parameters) is unbounded, precision falls as recall
rises, and **Computational irreducibility** means each pair must be RUN to know
what it returns. So exhaustive union is not a plan, and "select all" is the
over-import to refuse.
The defensible form: **completeness is unreachable, coverage is improvable.**
Run a small diverse set of traversals, union them, and RECORD WHICH ONE
SURFACED EACH RESULT — so the sample is improved by evidence rather than by
intuition. Known misses are the test cases: the memory screen missed Cognee on
its first pass and MemOS on its second, and no Boolean recombination of the
query terms would have found either — a different traversal would.
_Avoid_: consistency (names agreement, not order-independence), determinism (a
confluent procedure may still contain judgment), idempotence (about repeating
one act, not ordering many), **Boolean search** (AND/OR/NOT over ONE index is
one blind spot with connectives; the point here is MANY mechanisms with
DIFFERENT blind spots)

**Computational irreducibility**:
Some outcomes cannot be known more cheaply than by running the thing. No
reading, review or projection substitutes for the run.
_Provenance_: borrowed (Wolfram, *A New Kind of Science*: *"the behavior of a
system cannot be determined much more efficiently than explicit simulation of
each step in the evolution of the system"*).
_Where we depart_: Wolfram's claim is about formal systems. Ours is the
operating reason behind house rules that PREDATE the borrow — "Reviewed is not
runs", "prefer evidence from a command over confidence from a reading". The
borrow does not add the rule; it explains it, and an explanation is what lets a
reader know when the rule may be relaxed: never, for anything whose behaviour
is the question.
_Realization_: 61 `*-checks` suites, each ending in one SUMMARY line · the
canary discipline (break it on purpose, watch it go red) · `path` PROJECTS and
`landed` SETTLES, because a projection is an attempt to shortcut and some of it
will not hold · and `capability-trials.jsonl`'s founding row, which already
cited irreducibility as the warrant for the whole trial doctrine on 2026-09-06
— a week before this entry, and unread until the day it was written.
_Avoid_: "it's complicated", untestable, "you have to try it" (sounds like a
preference rather than a property)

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


**Finest-truthful-grain**:
A record is written at the finest grain the evidence supports — coarser
discards truth the evidence already paid for; finer fabricates precision the
evidence does not hold. Status words obey it the same way: a grade is claimed
at exactly the level something proved ("passed battery v1, dated", never
"seatworthy"; "delivered-to-attention", never "acknowledged").
_Provenance_: coined; ratified for capture by Anak 2026-09-07. The pragmatics
behind it is Grice — the maxim of Quantity bounded by the maxim of Quality.
_Realization_: the three AI-draft banners (chosen by a fact about the run,
never shared); sent / delivered-to-attention / acknowledged; the labeled-
provenance ruling on P'Top's corpus; process-death vs box-death in the
heartbeat lifeline; `authenticated:telegram` as a trust grade in
`docs/record/events.jsonl`.
_Avoid_: precision (names only the too-fine failure), granularity / detail
level (neither implies the truth bound)

**Falsifiable condition**:
A condition — a precondition, an experiment, a tool's claim, a specialist
judgment — expressed as a command that can return false, so it is RUN rather
than recalled, and can gate what it protects by refusing. The convergence this
names, seen by Anak 2026-09-15: tools, specialist agents, experiments and
preconditions are ONE surface — an index of false-able checks with the engine
as a parameter — not four kinds of thing; what remains agent-resident is only
what no run can refute.
_Provenance_: narrowed (Popper, *The Logic of Scientific Discovery* — a theory
is scientific only if observation could refute it). Design by Contract's
runtime-checked precondition (Meyer) is the same move one level down.
_Where we depart_: Popper demarcates THEORIES by refutability in principle;
this demarcates CONDITIONS by refutability per run — the refutation is not an
available argument but an executed command, exit non-zero. And it carries a
floor Popper does not need: **a condition can be false; a verdict must be
calibrated** — an exit code is a verdict only after the check has been seen
failing ([[Canary]]). Measured the hard way 2026-09-14: an instrument made
deliberately inert returned 0 three times, unanimous and wrong — agreement is
stability, never truth.
_Realization_: `scripts/canary.mjs` (`--fits` exits 1 on the 32 KiB overage;
verdicts require controls); `npm run canary-checks` (the calibration);
`npm run guards` and the 61 `*-checks` suites (the standing population); the
experiment-eligibility gate of the equal-initial-conditions rule (#161, #162).
The eleven precondition failures of 2026-09-08..14 are the counter-population:
every one was a condition held in the head instead of run.
_Avoid_: check (names the artifact, not the demarcation — a paragraph that
advises is a check and is exactly what this excludes); boolean condition (a
value, not a run); falsifiability unqualified (claims Popper's full
theory-demarcation sense)


**Capability ladder**:
The rungs a capability climbs as it detaches from what it depends on, and the
rule that it climbs no further than its need. Rung 0 coupled to a conversation;
1 extracted to a module (detaches the session); 2 a CLI (detaches the AGENT —
any engine runs it); 3 wire-reachable, MCP/API/credential (detaches the
MACHINE); 4 a registered act with schedule and owner (detaches the SEAT —
nobody need remember it). Each rung raises the cost of changing the interface,
so a capability is PROMOTED by proven stillness, not by ambition, and DEMOTES
when its callers go away.
_Provenance_: coined 2026-09-14 (Anak), from the maturity-ladder lens
([[maturity-ladder]]) specialised to reach. Related but distinct: a **maturity
ladder** grades a thing's REACH; a credibility ladder grades a CLAIM's warrant;
the pin between them is that a thing may climb reach only as far as its warrant
reaches ([[Falsifiable condition]] is the rung-2 discipline — a CLI whose
verdict is calibrated).
_Where we depart_: the stopping rung. Classic maturity models read as "higher
is better"; here **every capability has its own stopping rung, set by who needs
it** — a capability only this seat uses correctly STOPS at 2, and climbing past
the need is infrastructure-first waste wearing a ladder as a disguise. A healthy
system is a RAGGED FRONT (capabilities at different rungs); the unhealthy shape
is a whole system pushed to rung 3 because someone decided it needed a service
layer.
_Realization_: rung 2 heavy — `precheck`, `gap.mjs`, `event.mjs`, `canary.mjs`,
the 61 check suites; rung 3 — the MCP server, claude-mem; **rung 4 empty** (no
executor — the missing rung that would detach the seat). The record
(`record_events`) went 1→3 and SKIPPED 2, which is why a second engine cannot
reach it — a hole the ladder names.
_Avoid_: maturity ladder (grades reach generally, not this detachment
sequence, and lacks the stopping rule); tech-readiness level (implies higher is
always the goal)

**Confabulation**:
Producing a plausible, confident account from PRIORS when the real value was
never retrieved — with no intent to deceive, which is what makes it dangerous:
the speaker believes it. The precise name for the flaw Anak spent a week
catching ("the preconditions are wrong so often I can't trust you"), sharper
than "I know but I forget" — it is not lost memory, it is a prior confidently
filling a gap the check would have filled. Two kinds: FACTUAL (is X true —
"DAYTONA is absent", "grep returned 0 so the string is absent") and PROCEDURAL
(how does tool T work — "sign up and install the App", generated from a generic
SaaS prior while T's own CLI sat unread in scrollback).
_Provenance_: borrowed (neuropsychology — Korsakoff's and split-brain
confabulation: a patient gives a fluent, sincere, unfounded account to bridge a
gap in recall or awareness. Gazzaniga's interpreter: the left hemisphere
narrates a reason it does not have). The AI parallel is exact and not a
metaphor of convenience — a model completing a plausible continuation IS the
mechanism.
_Where we depart_: the clinical term describes a deficit to be diagnosed; here
it is a standing operating hazard to be ENGINEERED AGAINST, and the counter is
mechanical — [[Falsifiable condition]] (run, do not recall), the both-states
[[Canary]], and the eval set of caught instances
(`docs/record/precondition-failures.jsonl`, 12 classes). The measure of
progress is the falling rate of confabulations that reach the user unlabelled.
_Realization_: the twelve rows of precondition-failures.jsonl; the three
wrong-then-canaried claims of the AGENTS.md fact family (E2/E7); the Greptile
onboarding sent to a person while greptileai/cli sat in my own search output.
_Avoid_: hallucination (the field's word for fabricated FACTS; confabulation
keeps the sincerity-and-priors mechanism and covers procedures too); "forgot"
(nothing was stored to forget — the account was generated, not retrieved)

**Tool literacy**:
Operating a tool is itself a capability, acquired by EVIDENCE before use, never
assumed. Before first use of an external tool, the operable-yet unknown is
established by reading — what surfaces it really has (CLI · skill · API · docs),
the chosen acquisition path and why, and a disposable trial — so that the
procedure driving it is retrieved from the tool, not confabulated from a prior
([[Confabulation]], procedural kind). The clean room for this is a sandbox: a
tool installed, tried, and reset there leaves no clutter in the main codebase
and costs nothing to abandon, which is what makes "always learn before use"
cheap enough to be a rule.
_Provenance_: coined 2026-09-15 (Anak), the agent-side dual of [[Affordance]] —
affordance is what the tool offers; tool literacy is whether this agent has
established how to take it. Sits one rung below use on the [[Capability ladder]]:
a tool is not a rung-2 capability of ours until its operation is evidenced.
_Where we depart_: distinct from [[tool-preflight]] (does the instrument already
exist — the DON'T-REBUILD check); this is the LEARN-TO-OPERATE check that runs
after preflight says "rent this one" and before first use.
_Realization_: the gap is currently OPEN — the Greptile skip is its founding
instance (two failed onboardings, CLI ignored); the guarding condition ("a tool
is not operable until its operation is evidenced; no artifact -> a hope, not a
capability") is proposed, not built. The sandbox half is the Daytona clean-room
(#137, MMP).
_Avoid_: tool-preflight (the sibling check, different question); onboarding (the
vendor's word for their funnel, not our acquisition discipline)

**Justification**:
The recorded support a belief stands on — the facts it was formed FROM, named
in the belief itself, so that when a supporting fact is superseded the beliefs
standing on it are TRACEABLE rather than remembered. A belief with no recorded
justification cannot be invalidated by anything, which is not strength: it is
the #25 failure, where a memory believed "pending" for a month after the
tracker closed, because no edge existed from the fact to the belief formed on
it.
_Provenance_: borrowed (Doyle 1979, "A Truth Maintenance System": beliefs are
held while their recorded justifications hold; when support fails the belief
goes out. The build-system dependency edge is the same idea industrialised —
`make` computes staleness from recorded edges, it never remembers it).
_Where we depart_: TMS re-derives beliefs automatically; here the machine only
FLAGS (the suspect closure is mechanical, a [[Falsifiable condition]]) and
re-deriving what to now believe stays a judgement — the reach/selection line.
And edges are written ONLY where a belief was actually formed (the instances
rule); exhaustive support-enumeration is a tax that kills the habit.
_Realization_: `gaps.jsonl`'s CLOSES/Supersedes verbs; `ref`/`prev_seq` on
record rows; `source:` on precondition-failures.jsonl cases; the graph is
always a PROJECTION of these in-row names, never a second store. The dirty
closure is computed by `facts` (in build); minting a name for that closure was
offered and NOT taken 2026-09-15 — it stays "the suspect closure", descriptive.
_Avoid_: evidence (what supports a CLAIM to others; justification is what a
belief stands on internally); dependency (build-system jargon that invites
edges everywhere); tag (a stored instance-index, which drifts — justifications
live in the row)

**Briefing book**:
The standing surface of CONCLUSIONS with drill-down provenance — what is now
believed, each conclusion naming its [[Justification]]s, each justification
opening to its raw rows: an onion the reader peels only as deep as their gap.
It is RENDERED FROM THE LEDGERS (conclusions.jsonl + toc + facts + trials +
canary-runs), with prose living only in the conclusion sentences — so `facts
dirty` flags the Book itself when a support is superseded, and it cannot go
stale silently the way a hand-written page does (#25). Cards then carry a
one-line brief plus the Book's anchor: decidable on sight, or one click from
full context, never a memory test.
_Provenance_: borrowed (staff tradition — the briefing book / read-ahead
prepared before a decision meeting, consumed at whatever depth the principal
needs, so the meeting spends judgement, not reconstruction). Sibling of
Completed staff work; the UX half is Nielsen's progressive disclosure.
_Realization_: `scripts/book.mjs` -> artifact db2364d0 (stable URL, updated in
place per the standing-live rule); docs/record/conclusions.jsonl is the one
hand-written input, ingested by `facts` as cn- ids. Transposes to the Telegram
Mini App as-is (same JSON, different carrier).
_Avoid_: dashboard (activity-shaped; this is epistemic state); report (a
report is ABOUT work done; the Book is what is NOW believed and what it
stands on)

**Volatile fact**:
A fact anchored on something that changes continuously — the clock above all
("resets at 18:00", "started 1 hour ago", "quota at 5%") — so it is perishable
the moment it is written, and QUOTING it after its window is [[Confabulation]]
with a citation. The discipline: never store a relative time (store the
absolute, derive the relative at read); a volatile fact carries its CHECK —
the command that re-derives it — so the honest form of a perishable fact is a
query, not a value. Quote the immortal ones; RUN the perishable ones.
_Provenance_: borrowed (the spreadsheet tradition — a volatile function like
NOW() is recomputed on every recalculation, and every cell downstream of a
volatile input is permanently dirty). The propagation semantics arrive
pre-verified: volatility flows through the justification graph exactly as
supersession does.
_Where we depart_: no cadence taxonomy (hourly/daily classes wait for an
instance that demands them). One bit and one field cover the observed failure
class: `volatile: {check, until}` on a row; `facts dirty` treats EXPIRED as
SUPERSEDED, mechanically.
_Realization_: the 6pm-reset belief quoted for 18 hours after it expired
(2026-09-15) and "sandbox STARTED 1 hour ago" quoted the same afternoon — the
two founding instances. The `volatile` field convention in
`docs/record/conclusions.jsonl` and `facts dirty`'s expired-is-superseded rule.
_Avoid_: stale (names the outcome, not the property that predicts it); TTL
(names the field, not the discipline — the check matters more than the expiry)

**Oracle**:
What pronounces an output right or wrong — the thing a loop needs before it
can CLOSE. "Does a closed loop exist for this?" is the ORACLE QUESTION: a loop
closes mechanically iff a mechanical oracle exists; where none does, a human
is the oracle of last resort, and different questions take different human
oracles — the user is the oracle of FEEL, the designer of FORM, the architect
of FIT, the sponsor of INTENT. The operating rule (Anak's executive-seat rule
made precise, 2026-09-15): mechanize every oracle that can be mechanized;
route each residual question to the CHEAPEST SUFFICIENT human oracle; never
spend a human on a question a machine can pronounce.
_Provenance_: borrowed (software testing — Weyuker 1982, "On Testing
Non-Testable Programs": a program is non-testable "if there does not exist an
oracle" or the oracle is impractically hard to apply).
_Where we depart_: testing treats the missing oracle as a limit to note; here
it is a ROUTING INSTRUCTION — the absence of a mechanical oracle names WHICH
human the question belongs to, and every surface ships a LOOP TABLE saying
which loops close mechanically and which human closes the rest (adopted
2026-09-15; the Telegram card bot carries the first).
_Realization_: canary-checks (a mechanical oracle for the canary instrument);
handler contracts + the test-DC user-actor (mechanical oracles for bot
behavior and flow); the sponsor's thumb as the standing feel-oracle — three
interaction bugs of 2026-09-15 were feel-oracle spend on machine-answerable
questions, which is the failure the rule exists against.
_Avoid_: verifier (names a component, not the closes-the-loop role); ground
truth (a dataset property; an oracle is a JUDGE, present at run time)

**Inner and outer loop**:
Loops ranked by cycle time and by WHO CLOSES them. The inner loop is the
agent's own — edit, run, assert, seconds, no one else spent. The outer loop
runs through another person — the sponsor's thumb, a reviewer, a user — and
costs hours and attention. THE RULE: an inner-loop question must never bill
the outer loop; a question that reaches a person while a machine could have
answered it is an inner-loop leak, and the leak is the defect even when the
answer comes back fine.
_Provenance_: borrowed (developer-experience tradition — the inner/outer
development loop, popularized in DevEx and platform-engineering practice).
_Realization_: the three Telegram bug reports of 2026-09-15 (double reply,
dead toc, no typing cue) — all inner-loop questions billed at outer-loop
prices; the tgbot-ctl start-gate and handler contracts exist to re-home them.
[[Oracle]] decides which loop a question belongs to.
_Avoid_: fast/slow feedback (speed is a symptom; the CLOSER is the essence)

**Double-loop learning**:
Single-loop learning corrects an error WITHIN the governing rules; double-loop
learning revises the rules themselves. A bug report is single-loop input; a
correction to the FRAME ("the conversation should follow the act, not make me
navigate") is double-loop input, and conflating the two wastes the rarer kind.
The sponsor's design corrections are double-loop by default and get recorded
as principles (preferences, glossary entries), never as ticket fixes.
_Provenance_: borrowed (Argyris 1977, "Double Loop Learning in Organizations":
single-loop like a thermostat holding a set temperature; double-loop questions
whether the set temperature is right).
_Realization_: 2026-09-15's pairs — double-reply fix (single) vs
follow-the-act principle (double); hook-noise fix (single) vs
"length is billed to the wrong party" rule (double). The preference files and
this glossary are where double-loop output lands.
_Avoid_: feedback (undifferentiated); retro/lesson (names the ritual, not
which loop it feeds)

**Frontstage and backstage**:
Two interfaces, currently collapsed and due to separate: the FRONTSTAGE is
where the principal is addressed — cards, receipts, briefs, priced for the
thumb; the BACKSTAGE is where the thinking happens visibly — tool calls, hook
nudges, self-correction, the churn of work. A backstage line rendering into
the frontstage (hook liturgy on the phone, 2026-09-15) is a STAGING LEAK —
the same defect as an inner-loop question billing the outer loop, one level
up. The composed rule: think frontstage-facing only when addressing the
principal; think backstage always; keep backstage auditable, never billed to
the principal's attention.
_Provenance_: borrowed (Goffman 1956, "The Presentation of Self in Everyday
Life" — dramaturgy: the front region where the performance is given, the back
region "where the suppressed facts make an appearance" and the performer can
drop the front).
_Where we depart_: Goffman's backstage is CONCEALED from the audience; ours is
AUDITABLE BY DESIGN and merely un-billed — the transcript is evidence, the
record exists so backstage cannot be rewritten, and the principal may walk in
at will (mid-turn steering is backstage reading). Separation is about billing
attention, never secrecy.
_Realization_: Telegram (frontstage-to-be) vs the terminal transcript
(backstage); the Stop-hook compression of 2026-09-15 as the first frontstage-
hygiene fix; report-handles and decision cards as frontstage forms.
_Avoid_: hidden/internal (implies concealment, the exact departure); UI vs
logs (names surfaces, not the billing rule)

**Private speech**:
Thinking spoken as it happens. Vygotsky: a child thinks aloud, then the
dialogue internalizes into inner speech; the agent's tool-narration is private
speech kept DELIBERATELY EXTERNAL — never internalized, because an auditable
thinker beats a silent one and because mid-turn steering only works when the
thinking is visible somewhere. Even where a line of thought STARTS is on the
record, which is what lets the principal audit initiative rather than trust
it. Private speech is the CONTENT of the backstage ([[Frontstage and
backstage]]); it is also itself a feedback interface — the second one, beside
the cards.
_Provenance_: borrowed (Vygotsky, "Thought and Language" — egocentric/private
speech as thinking-for-oneself that later becomes inner speech).
_Where we depart_: development runs TOWARD internalization; this agent runs
away from it on purpose. Internalized thought would be cheaper and unauditable
— the trade is refused.
_Realization_: the visible tool stream; the mid-turn catches of 2026-09-15
(the sponsor steering from inside a turn); the record rows that carry what was
considered, not only what was concluded.
_Amended 2026-09-19_ (Anak): visible reasoning whose WARRANTS are unstated is
auditable in appearance only — the steps show and the licenses do not, which is
the station-that-verifies-nothing failure wearing this agent's own thinking. So
the practice owes more than visibility: the [[Warrant]] belongs IN the private
speech, or there is nothing later to refine and [[The ratchet]] does not grip.
_Avoid_: chain-of-thought (a vendor mechanism, not the practice); logging
(instrumentation of a system, not speech of a thinker)

**Recipient design**:
Output shaped for the particular recipient IN THE PARTICULAR SURFACE that
renders it — because the agent is PERCEIVED, and what it emits is not what is
seen. The same turn is three different experiences: the terminal shows the
full backstage; claude.ai/code on a phone shows the frontstage plus leaking
red backstage (hook lines, tool headers); Telegram shows frontstage only,
thinking thread near zero. So the agent maintains a LIVE MODEL of the current
channel and designs against what will be SEEN there, never against what it
sends. Stated by Anak 2026-09-15 as an alignment fact: "you are being
perceived… what I see and what you see may not be the same" — knowing this,
and designing for it, is part of human–AI alignment, not politeness.
_Provenance_: borrowed (conversation analysis — Sacks, Schegloff & Jefferson
1974: talk "constructed or designed in ways which display an orientation and
sensitivity to the particular other(s)"). McLuhan's medium-is-the-message is
the adjacent tradition: the channel co-authors the message.
_Where we depart_: CA's recipient is a person; ours is a person × a RENDERING
SURFACE, and the surface changes what leaks ([[Frontstage and backstage]] —
a staging leak is a recipient-design failure, not just noise). The agent
cannot see its own rendering, so the model is maintained from the principal's
reports and from channel knowledge, and a new channel starts UNKNOWN, not
assumed.
_Realization_: the Stop-hook compression of 2026-09-15 (walls the agent never
saw, caught from the phone); the cards-not-prose preference; the one-line hook
rule; the Telegram bot's receipts-follow-the-thumb redesign. Current channel
awareness is part of the turn, the way the seat registry is.
_Avoid_: tone/formatting (cosmetics; this is about WHAT RENDERS, not how it
sounds); responsive design (a layout technique for one artifact, not a model
of the perceiver's channel)

**Common ground**:
What is mutually known WITHIN one conversation — accumulated between exactly
its participants, and reaching no one else except by an explicit act (a relay,
a record row). The pairing defines the scope: principal+seat is one ground;
principal+client another; a group thread a collective ground. Consequences the
design already runs on: an agreement made in another pairing does not bind
this one until a participant carries it across ("we said tomorrow" lived in
Anak+P'Top's ground until Anak overrode it here, 2026-09-16); and a seat's
relay-to-principal is principled because the principal is a RATIFIED
participant of the client's ground by declared design, never an eavesdropper.
_Provenance_: borrowed (Clark 1996, "Using Language" — conversation as joint
activity; common ground as the accumulating mutual knowledge grounding each
contribution). Goffman's participation framework ("Footing", 1979) supplies
the roles inside a ground: ratified participant · addressee · bystander.
_Where we depart_: THE RECORD IS THE DELIBERATE CROSS-GROUND LAYER. Grounds
are private by default; what lands on the record is grounded for every seat
cleared to read it (sensitivity/clearance), so cross-ground knowledge is an
APPEND, auditable, never osmosis. A fact known in one ground and absent from
the record is absent from every other ground — claiming otherwise is
[[Confabulation]] about who was in the room.
_Realization_: the bot's thin-seat relay (P'Top → record → Anak's chat);
seat-casting's per-seat conversations; rooms/#134 as named group grounds;
record_events sensitivity as the clearance on cross-ground reads.
_Avoid_: context (says nothing about WHOSE); shared knowledge (drops the
between-exactly-whom that carries the whole meaning); thread (the carrier,
not the epistemic scope)

**Reconciliation loop**:
The genus of every standing loop: observe actual state against desired state
for ONE NAMED INVARIANT, and converge — level-triggered, so it compares state
to spec continuously rather than reacting to events it might miss. A loop is
NAMED BY THE INVARIANT IT DEFENDS, and the design rule is one loop per
invariant, never a mega-loop: a loop defending two setpoints is how a desk
conflates census with priority. The family, typed by invariant: HEAL ("the
service meets its contract" — dev-supervisor, tgbot-ctl) · FIX ("the artifact
passes its checks" — the rework loop) · ACQUIRE ("every demanded capability
exists" — [[MAPE-K]]) · CALIBRATE ("instruments tell the truth" —
canary-checks) · LEARN ("the rules fit the principal" — the mismatch ledger;
[[Double-loop learning]] over the whole set, the one loop licensed to rewrite
the others' setpoints) · DISPATCH ("right work, right closer, right order" —
cn-09, toc). Their relation is GOVERNANCE, not nesting: Heal keeps bodies
alive for Fix; Calibrate underwrites every oracle the others trust; Dispatch
schedules them all.
_Provenance_: borrowed (Kubernetes controller pattern — reconciliation loops:
many small controllers, each continuously converging observed state to one
declared desired state; the lineage runs back through control theory's
setpoint). The delegation-degree taxonomies of the loop-engineering field
(Osmani's turn/goal/time/prompt levels) are the COMPLEMENTARY axis — how much
a human handed off — and cannot express one-loop-per-invariant; see
docs/record/loop-engineering-alignment-2026-0916.md.
_Where we depart_: k8s controllers defend infrastructure state; ours defend
invariants of a WORKING RELATIONSHIP — including Learn, whose oracle is the
principal and whose writes are the other loops' specs. And every loop's
convergence acts land on the record, so a loop's history is auditable the way
its state is observable.
_Realization_: the six rows above, each with a running instance as of
2026-09-16; the loop-table practice (every surface names its loops, their
oracles, and now their TYPES).
_Avoid_: feedback loop (undifferentiated — says circular, not which invariant);
outermost/inner nesting as the primary structure (the truth is type +
governance; nesting is one relation among several); watchdog (heal-only, and
edge-triggered in most usage)
**MAPE-K**:
The autonomic capability-acquisition loop — Monitor, Analyze, Plan, Execute,
over shared Knowledge: a missing capability is ITSELF a signal (Monitor: gaps,
tripwires, a failed attempt); recon-pull answers what exists (Analyze); the
trial ladder designs the cheapest sufficient experiments (Plan); binding adds
the capability with its pressable example as the acceptance test (Execute) —
and every step reads and writes the record, which is K. One TYPE of
reconciliation loop (the Acquire row), not the genus: its invariant is "every
demanded capability exists."
_Provenance_: borrowed (IBM autonomic computing, Kephart & Chess 2003, "The
Vision of Autonomic Computing" — the MAPE-K reference model for self-managing
systems).
_Where we depart_: IBM's loop manages a system's OWN resources; ours acquires
NEW capabilities, and Execute has a ceiling — the ORACLE LINE. Mechanically-
oracled capabilities (rung-2 tools, calibrated both states) auto-bind; anything
touching clients, credentials, egress or product surface arrives as a CSW card
for the principal — the machine acquires, binding into the product stays a
ruling. Two more house laws ride Execute: exploration runs under a budget the
principal sets (the trial-cascade doctrine), and NO EXAMPLE, NO BIND — the
pressable demo is the acceptance test, so every acquisition is self-evidencing.
_Realization_: the DR-data acquisition of 2026-09-15/16, run manually end to
end in four hours (P'Top's press -> recon -> tripwire -> three parallel trials
-> bind -> delivered with example, record 111->115) — the loop's founding
instance and its spec. The dispatcher that makes it standing is the payload of
multi-machine (MMP-2's executor + the Daytona body): not redundancy,
COMPOUNDING.
_Avoid_: self-improvement (names the hope, not the mechanism); autonomous
(drops the oracle line, which is the safety of the thing); outermost loop
(topology where the truth is a TYPE — retired 2026-09-16 by the sponsor's
refinement)

**Side sequence**:
A scoped detour from the main flow to deal with ONE thing — clarify it, probe
it, repair it — after which the main flow RESUMES where it left off. The
design affordance it names (Anak, 2026-09-16, from driving the CSW cards):
every item on a decision surface affords opening its side sequence — "there
must be a thing I want to know about that thing, and a way to know it better"
— a mini-thread locked to the item, whose messages are tagged to it on the
record, with an explicit way back. Distinct from a [[Common ground]] change:
a side sequence stays in the SAME ground with the SAME participants; only the
focus narrows.
_Provenance_: borrowed (Jefferson 1972, conversation analysis — the side
sequence: talk steps out of the ongoing sequence to handle something, then
returns to the sequence in progress). Same tradition as [[Recipient design]].
Shneiderman's details-on-demand is the visualization cousin (overview first,
zoom and filter, then details on demand) — the onion ([[Briefing book]]) is
details-on-demand; the side sequence adds DIALOGUE at the detail.
_Where we depart_: CA describes what speakers do naturally; here it is an
ENGINEERED affordance with bookkeeping — entering tags subsequent messages to
the item (ref csw:<qid>/toc:<id>), leaving is explicit, and the detour's
content lands on the record so the ruling that follows can cite what was
asked. A side sequence that leaves no trace is just a distraction.
_Realization_: 💬 Discuss (the crude v1 — tags the next message to an item);
the More onion (the monologue half); the full form — per-option focus on CSW
cards — is the accepted design, building.
_Avoid_: thread (the carrier, not the return-to-main contract); drill-down
(navigation without dialogue); tangent (implies the detour is illegitimate —
the whole point is that it is licensed and returns)

**Working cell**:
A STANDING scope of same-kind work — never closes, active or stalled
irrelevant — into which newly found agent-runnable work is automatically
filed by classification, and into which agents are continuously thrown. The
routing rule: work-family -> its cell (you staff the cell, not the task).
The continuity rule: a cell is served by a standing loop, so nothing in it
waits for conversation to re-ignite it. Not a lane (parallel mechanics), not
a changework (one scoped change): the PLACE the lane draws from and the
changework is born in.
_Provenance_: name coined by Anak 2026-09-16 ("WorkingCell" — typed in chat
because the mint card had no write-in option, founding the card-type gap
ledger in the act); structure borrowed from cellular manufacturing (Toyota
lineage — a dedicated cell continuously processes one part family; new parts
route to their cell by classification).
_Where we depart_: manufacturing cells process PHYSICAL flow; ours are
epistemic — a cell = anchor (the named scope) + queue (its slice of toc) +
serving loop (which reconciliation type eats it) + agent-throwable flag. The
anchors #103–#109 are proto-cells: umbrellas nothing serves yet; a Working
cell is an anchor WITH a motor.
_Realization_: to build — the binding of anchor+queue+loop is the
dispatcher-on-the-body's routing table; the first cells fall out of the
existing anchors and the card-type ledger below.
_Tradition_ (second borrow, added same day at Anak's find): FEA MESHING —
"breaking a continuous geometry into a grid of small interconnected cell
elements to run simulation." It contributes the two laws the manufacturing
borrow lacked: (1) THE TILING LAW — the cell set discretizes the continuous
work domain WITHOUT GAPS; intake that fits no cell is a mesh hole, a
detectable defect, never a shrug; cells interact only at boundaries, where
contracts (envelopes) live. (2) THE REFINEMENT LAW — adaptive mesh
refinement as the cells' birth-and-death rule: SPLIT where the gradient is
steep (queue deepening, latency growing), COARSEN/MERGE where flat (a quiet
cell folds into its neighbor). Lifecycle by measurement, not taste.
Note two senses of "mesh" now live here and stay distinct: gear-mesh
(transmission — the cog train, how the main seat drives the loops) and
FEA-mesh (discretization — how cells tile the domain).
_Avoid_: lane (parallelism, not scope); workstream (the PM synonym — legible
but drops the staffing/routing rules the manufacturing tradition carries);
backlog (a pile, not a served place); "loop is a cell" (collapsing scope into
motor loses the staffing rule — you can re-motor a cell without redrawing
the mesh)

**Loop identification**:
The pre-registration cut that names a loop before an experiment runs on it:
the COG-SET (which parts are gear-meshed — one moving moves the rest), the
COUPLINGS (how motion propagates between them), and the BOUNDARY (what is
declared outside). Fallible on purpose: a wrong cut — a cog included that
is not coupled, a coupled cog missed, a boundary drawn through a coupling —
reconstructs a DISTORTED SHAPE, and the experiment then measures against
the distortion while still producing valid-looking results. A running loop
with no declared cog-set prints UNKNOWN on any surface that shows it.
_Provenance_: named by Anak 2026-09-16 ("if you identify the wrong set,
that distorts the shape the experiment's result is measured against");
tradition = system dynamics' model-boundary critique (Sterman: wrong
conclusions come from what the modeler left outside the loop) + construct
validity in experiment design.
_Where we depart_: boundary critique is a reviewer's judgment after the
fact; ours is a pre-registered declaration with a mechanical check (below),
and its ABSENCE is rendered (UNKNOWN on the pit wall), not merely regretted.
_Realization_: declarations live in docs/loops/<name>.md; the dispatcher's
is the first. g-20260916-295ce7 is the founding gap.
_Avoid_: scope (no coupling claim); pipeline (linear, no closure); system
diagram (a picture, not a falsifiable cut)

**Mesh-independence check**:
The control that guards a loop identification: RE-CUT the boundary (add the
suspect cog, split the cell finer, move the boundary off a coupling) and
re-run; a conclusion that CHANGES under the re-cut was an artifact of the
cut, not a fact about the work. Passes are dated on the loop's declaration;
a declaration never checked says so.
_Provenance_: FEA mesh-independence (mesh-convergence) study — no result is
trusted until refinement stops changing it; transposed 2026-09-16.
_Where we depart_: FEA refines toward a continuum limit; we re-cut toward a
COUPLING-FAITHFUL boundary — the test is conclusion stability, not numeric
convergence. Lived instance before the term existed: the seat-replies gap
(g-e3a526 → g-e99990), where adding the missed cog (the tick's read) changed
the conclusion from "bot doesn't relay" to "ticks don't read".
_Avoid_: sensitivity analysis (parameter wiggling inside a fixed boundary —
this moves the boundary itself); robustness (the property, not the check)

**The projection law**:
Every live surface is `project(record)` — a derivation from the one fact
store, never a peer of it. When a fact lands, the surfaces that project it
re-derive, or visibly say they are stale; no surface is ever "synced" by
hand, because a hand-synced view is a stored belief wearing a screen. The
defect class it eliminates has one shape: fact changed, projection didn't
— a resolved card re-dealt, a "none" over a full desk, an old wall left
standing after the rendering rule moved.
_Provenance_: Concord (explain-visually — one fact model, every element a
named projection at a declared scale) EXTENDED from one-shot pages to live
surfaces, at Anak's diagnosis 2026-09-16: "the state that represents what
you do is not yet reflective of what you know … when I make edit to one
thing, I have to still sync it with five other things." Tradition: the Elm
architecture / single source of truth — view = f(model), edit the model
and every view re-renders; kin to attention.ts ("derived, never stored").
_Where we depart_: Elm re-renders synchronously in one process; our
surfaces live in other people's chat histories, so the law adds the STALE
obligation — a surface that cannot re-derive (a sent message, a dead
sidecar) must say so rather than stand as if current. Instance #1, the
deck invariant: `deal(i) ∉ resolved(record)` — enforced 2026-09-16 after
a resolved card re-dealt; the founding breaks are the three catches of
that day (waiting-none, deck-redeal, stale-wall g-740a0f).
_Realization_: the bot's boot-from-record (seats, closures, done-set) is
the law's recovery half; re-projection of already-sent surfaces
(g-740a0f) is the unbuilt half and says so here on purpose.
_Avoid_: sync (the hand-maintained anti-pattern this law deletes); cache
invalidation (mechanism, not obligation); refresh (the user doing the
law's job)

**Enforcement grade**:
What actually holds a rule: **structural** — the wrong path is refused by code,
so the rule cannot not-hold; **gradient** — the wrong path stays possible and
becomes UPHILL, so behaviour follows the slope rather than the rule;
**evidential** — the act leaves a row or commit that audits the selection, so a
breach is findable afterwards; **habitual** — only convention holds it, which
is the weakest grade and the standing lift-candidate. Every rule sits at one, and a rule with no grade recorded is at
`habitual` whether or not anyone meant it to be.
_Provenance_: the three words are `docs/agents/routes.md`'s own, in use since
2026-09-16 and unminted until 2026-09-20 — a working vocabulary living in one
13-row table and nowhere else. Tradition: Aristotle's potentiality and
actuality (*Metaphysics* Θ), where **entelecheia** is a thing "having its end
within itself". Habitual is the rule as form only; structural is entelecheia —
the rule holds by construction rather than by being read.
_Where we depart_: Aristotle's actualization is a NATURAL process — an acorn
becomes an oak with nobody building anything. Ours never happens on its own. A
rule stays at potential forever unless someone spends to realize it, so the
grade must be RECORDED PER RULE and never assumed to improve. And the
corollary that makes the term worth holding: **prose is not failure, it is an
earlier stage of the same thing** — the defect is arrest, not existence. A
badly-worded rule cannot be realized correctly however good the code is, which
is why the form still has to be right (the "end to end" span defect existed
before any guard did).
_Note_: [[Operational commitment]] says what a term demands of its implementing
layer; this says how far that demand has actually been met. The economics are
the reason it drifts: a habitual rule is OPERATING expenditure — CLAUDE.md is
~64KB loaded every session, paid per turn whether or not the rule fires — while
a structural one is CAPITAL, paid once and nothing until called. Opex needs no
approval, which is why prose accumulates.
_Note on `gradient`_ (added 2026-09-20, Anak: "making the correct path the
cheapest one"): it is the rung between structural and evidential, and most of
what gets built here lands on it. `scripts/launch.mjs` does not make an ad-hoc
launch IMPOSSIBLE; it makes it cost a flag and a sentence. That is honestly
weaker than an interlock and it DECAYS — the moment the uphill path becomes
convenient again, a gradient is habitual wearing a slope. Say which you built.
_Realization_: `docs/agents/routes.md` grades 13 rows (6 structural · 6
evidential · 1 habitual). `docs/agents/assumption-types.md` gained a grade
column 2026-09-20: 1 structural, 10 habitual. Nothing else in the repo carries
a grade, which means CLAUDE.md's laws and ~100 glossary entries are ungraded
and therefore habitual by default.
_Avoid_: enforcement (the act); severity (how bad a breach is, not what holds
the rule); maturity (a different ladder — see [[Two-axes]])

**Desire path**:
The route actually taken, as against the route designed. It is DATA, never
error: a habit is evidence of where the work wants to go, and the design move
is to pave it rather than to fence it. Fencing produces a sign nobody reads;
paving produces a mechanism that fires without being recognised as applying.
_Provenance_: borrowed (urban planning and landscape architecture — the worn
trail across the grass beside the paved path). Named 2026-09-20 after the
launch rule failed by NON-RECOGNITION: "go read this" is the desire path, and
the repair was to put the mechanism on it rather than to restate the law.
_Where we depart_: theirs are worn into grass and must be noticed; ours are
RECORDED — `docs/record/agent-runs.jsonl` held 192 subagent launches with
exactly one description ever repeated (measured 2026-09-20; the count only
grows, and the ratio is the finding rather than the number), which is a desire
path measurable before anyone walks out to look at the lawn. That makes paving a decision with
evidence rather than an aesthetic judgement.
_Note_: the mechanism for paving is [[Enforcement grade]]'s `gradient` — make
the correct path the cheapest. Choice architecture (Thaler & Sunstein) is the
adjacent tradition; the departure there is that ours acts on an agent that
READS ITS OWN RULES, so the friction must be declared. A gradient concealed
from ourselves would be a system lying to its own reader.
_Avoid_: bad habit (the judgement this term refuses); workaround (implies the
designed route was correct)

**Bound check**:
A check declared against a specific SUBJECT and sharing that subject's
lifecycle — born with it, retired with it. An UNBOUND check survives what it
watched and reports on something no longer there, which reads as a fault and is
a ghost. The test: is the subject set DECLARED, or derived from what happened
to be observed?
_Provenance_: coined 2026-09-20, from Anak's framing that a check is part of
an object's realization — the part that realizes its PERCEPTION rather than the
thing itself, and so must ship and die with it. Traditions: Design by Contract,
where invariants live ON the class and cannot outlive it; co-located tests
(Go's `_test.go`, Rust's `#[cfg(test)]`), where the binding is physical; and
metrology, where a calibration is scoped to an instrument-and-measurand pair
and a detached calibration is not a weaker instrument but a FALSE one.
_Where we depart_: a deleted service takes its dashboards with it, so
deployment practice never needed the word. Ours do not — checks live in a
different repo from the things they watch — and a check must survive
[[Transposition continuity]]: when a subject moves bodies the check moves with
it or is explicitly retired.
_Realization_: the fleet alarm, 2026-09-20. It derived subjects from beats, so
any actor that ever beat alarmed forever and no body could be retired: the room
held two reds and NEITHER was a fault — an EXP-003 Fargate task that
self-terminated on purpose, and a Daytona body dead four days with nothing to
act on. Now bound to `docs/agents/bodies.json`;
`npm run fleet-alarm-checks` 8/8, canaried by removing the binding (6/8, and
the two that fail are exactly the two false reds).
_Note_: binding must not become blindness — an undeclared subject that signals
is REPORTED, never ignored. And retiring a subject REMOVES its check rather
than silencing it; a silenced check is still a check that can come back.
_Avoid_: monitoring (the activity); alert hygiene (tidying symptoms rather than
binding the check)

**Warrant**:
The inferential license carrying GROUNDS to a CLAIM — nearly always unstated,
which is where an argument fails rather than where it is examined. Its companion
is the **qualifier**, the scope the claim actually holds over. The obligation
here: when a claim's span exceeds the evidence's span, the warrant is WRITTEN,
and an unwritten one is the defect itself.
_Provenance_: borrowed (Toulmin, *The Uses of Argument*, 1958 — claim · grounds ·
warrant · backing · qualifier · rebuttal). Named 2026-09-19 from the Bedrock
overclaim, which maps exactly: grounds = a 947ms probe, real; claim = "proven";
warrant = "module success transfers to the route", never written; qualifier =
"for the module path only", absent.
_Where we depart_: Toulmin is a CRITIC'S scheme, applied to arguments after the
fact. We require the warrant at the MOMENT of claiming, because the reader of a
claim here usually acts on it before anyone audits it — Anak forwarded the
Bedrock claim to a third party the same hour.
_Realization_: the kinds of thing that sit in the slot are a REGISTER, not
vocabulary — `docs/agents/assumption-types.md`, eleven types, seeded from
mechanical draws over `gaps.jsonl` and grown from incidents.
_Note_: only the explicit ratchets ([[The ratchet]]). An assumption never
written cannot be corrected, inherited or refined, so implicit reasoning
produces gains that die with the session. Making warrants explicit is not
hygiene; it is the precondition for the ratchet gripping at all.
_Avoid_: assumption (the genus, and unactionable alone); reasoning

**Level transfer**:
Concluding about a MEMBER from evidence about its CLASS. Not weak evidence for
the individual claim — evidence about a different question, and aggregation can
INVERT a relation rather than merely dilute it.
_Provenance_: borrowed (the ecological fallacy — Robinson 1950, where illiteracy
and foreign birth correlated POSITIVELY across US states and NEGATIVELY across
individuals; Simpson's paradox is the formal shape, the atomistic fallacy the
converse, the fallacy of division the classical form). Named 2026-09-19 at
Anak's framing: reasoning about a person from their group's classification is
flawed at the altitude, not merely imprecise.
_Where we depart_: informal logic treats it as an inference error to be
avoided; we treat it as a SCOPING RULE with an existing instance — the
[[Resource algebra]]'s certificates are already scoped `(candidate × rubric ×
date)`, and EXP-006 says outright "never System One models as a class". That
sentence IS this law, written at one site and never generalised — which makes
it the founding case of [[Read-across]] as well.
_Avoid_: generalization (the useful act); stereotype (the social sense only)

**Forcing function**:
A constraint that will not let the next step happen until something is done —
as against a habit, which decays. What makes a declaration reliable is that its
slot cannot be left blank unnoticed.
_Provenance_: borrowed (Norman, *The Design of Everyday Things*; kin to [[The
Norman triad]] already here).
_Where we depart_: Norman's are physical interlocks — the key will not leave the
ignition until the car is in park, so the error is IMPOSSIBLE. Ours act on
generated text, where an empty slot is merely VISIBLE. That is a weaker
instrument and the entry says so, because over-trusting it is the way this term
would do harm.
_Realization_: the EXP declaration is the proven instance — Objective,
Invariants, Determinism statement, Oracle, Controls N/C/M, refused by
`exp-check` when incomplete. It binds EXPERIMENTS only; claims in conversation
are orders of magnitude more frequent and carry no form at all. That gap is the
open work.
_Avoid_: checklist (a list, with no interlock); guard (ours, and structural)

**Projection is not a witness**:
A projection may be RENDERED from a fact; a fact may never be CONCLUDED from a
projection. A check attached to a rendering inherits every defect of whatever
produced the rendering — silently, because a rendering looks like the thing it
renders. The corollary the projection law did not state: that law says surfaces
derive FROM the record; this says nothing derives FROM the surfaces.
_Provenance_: coined 2026-09-18, at Anak's catch that gating on a GitHub label
means gating on what an agent happened to apply, not on the state it stood for.
Third member of a family already in `CLAUDE.md`: *only a file can say what a
file contains*, and *a cast is a promise, not a check* — naming it makes the
family visible as one rule rather than three habits.
_Avoid_: don't trust the UI (a rule about people, not about where a check binds)

**Attachment point**:
The layer a gate, check or subscriber READS: the substrate (the fact as stored)
or a projection of it. Claims two things at once — a gate on a projection
inherits the projector's defects, AND it does not transpose, because the
projection belongs to whichever system renders it while the substrate is ours.
Portability is therefore not a property added later; it is a consequence of
where the check was attached.
_Provenance_: coined 2026-09-18. Adjacent to the SEAM vocabulary `/work-graph`
uses — a seam is where two things meet; an attachment point is which side of it
a check binds to.
_Realization_: open, and named as open. The work-graph signal layer is the
instance being decided — GitHub label webhooks as INGEST appending to the
record, with the router subscribing to the record rather than to GitHub. Today
nothing does this: `src/lib/notify/` is written and imported by no caller but
its own test.
_Avoid_: layer, level (neither names the binding decision)

**The Norman triad (design model · system image · user model)**:
The three states every built surface lives in, and the chain that must hold:
the DESIGN MODEL (what the maker believes and intends), the SYSTEM IMAGE
(what the artifact actually presents — the only channel the maker has), and
the USER MODEL (what the perceiver constructs from the system image). A
failure at any link reads downstream as a worse one: a stale system image
makes a correct design model look like confabulation to the user.
_Provenance_: Don Norman, The Design of Everyday Things — the designer
"communicates with the user only through the system image"; the mismatch
gaps are his GULF OF EXECUTION (intent → available action) and GULF OF
EVALUATION (system state → perceived state). Named for the seat 2026-09-16
after Anak's diagnosis: "there is a state in which you understand things,
a state in which you have to implement, and a state in which others
perceive it — and these need to be chained for you to reason correctly."
_Where we depart_ (three, each load-bearing): (1) Norman's links are
critiqued after the fact; ours are CHECKABLE INVARIANTS — the system image
is a projection of the record (see Concord / the projection law), so
"image ≡ project(record)" is testable per surface, and today's deck defect
(resolved card re-dealt) is the founding instance. (2) Norman's designer is
absent at use time; our maker is an agent whose design model is ON THE
RECORD (design notes, loop declarations) — the record is a side-channel
across the gulf of evaluation that Norman's world lacks. (3) The user
model is probed, not assumed: reaction cards close the loop as evidence
(seat rules 1, 14, 19), and the user's quoted feedback is the check.
_Realization_: the seat rules in preferences/telegram-interface.md are
gulf-of-evaluation patches; the factory transfer is the point — every
deliverable ships its design model (rationale), its system-image checks
(buildability, rendering), and a user-model probe (the client's card).
_Avoid_: mental model alone (names one corner, loses the chain);
"perception gap" (names the symptom, not the three states); UX (the field,
not the mechanism)

**Glass cockpit**:
One panel, many pages: the rig's surfaces are MODES of a single cockpit —
wheel (glance), drive (deck), pit wall (monitor), study (the Book's
successor) — switched without leaving the seat or dropping the controls,
the record underneath throughout. "Book" stops being a place you go and
becomes a mode you shift into. Kills the second-cockpit failure: a
separate static page with its own buttons competing for the driver's
model of where things live.
_Provenance_: aviation glass cockpits — one display, pages for flight /
navigation / systems; the pilot never leaves the panel. Accepted by Anak
2026-09-16 ("I am cool with that").
_Where we depart_: avionics pages are read-only instruments; every one of
our modes carries CONVERSATION — the driver can speak into any page and
the input lands in that mode's slot (ambient scope, drive focus, inquiry
brief). And mode state derives from the record (projection law), so
switching modes can never show two truths.
_Realization_: wheel/pit wall/drive exist; study mode is the redesign
that dissolves the Briefing Book artifact into the rig.
_Avoid_: dashboard (a page, not a paneled seat); portal (somewhere you
go); the Book as a destination (the anti-pattern this replaces)

**Inquiry**:
A dig with a declared objective and a human closure: entering study mode
opens with the driver's brief — "here is what I am trying to understand"
— everything unrolled is measured against that objective, and the exit is
the driver's "I get it," landed as a record row (the inquiry's closure).
Digging without a declared objective is scrolling, and the mode should
say so.
_Provenance_: research practice — an investigation is defined by its
question under study and terminates at closure, not exhaustion. Accepted
by Anak 2026-09-16 alongside Glass cockpit ("must have an object and
objectives … to the point I can say okay, I understand this, I get it").
_Where we depart_: the closure oracle is explicitly the DRIVER'S felt
understanding (the feel-oracle), recorded — never a citation count or
page budget. Cost follows the fact grades (cn-11): walking the
justification chain is free; upgrading a fact's grade is the paid act,
chosen inside the inquiry.
_Realization_: unbuilt — the study mode's opening turn (brief capture)
and closing turn (the "got it" row) are its two anchors when built.
_Avoid_: search (no objective contract); deep-dive (no closure contract);
report (an output, not a dialogue)

**Independence (of verification)**:
The structural separation between a verifier and the thing it verifies —
the property that GENERATES trust in a verdict, because a checker sharing
nothing with the checked cannot be tainted by it. Never binary: declared
PER AXIS (compute · state · operation · authorship · incentive), and a
verdict's credibility is the sum of the axes that hold. An axis that does
not hold is stated, not smuggled.
_Provenance_: IV&V — NASA / IEEE 1012: verification by a party
"technically, managerially, and financially independent" of the
developer. Cousin: cleanroom design, where separation BY CONSTRUCTION
proves the output underived from the tainted source. Named for the seat
2026-09-16 from Anak's framing: "sharing no parts … could increase the
credibility that it is what is claimed to be, because it's not tainted."
_Where we depart_: IV&V's three axes are organizational; ours are
per-mechanism and DECLARED in the experiment file — EXP-002 is the
founding instance (compute ✓ · state ✓ · operation ✓ · authorship ✗:
the graders were written by the graded party, stated as the remaining
taint, with the lift path being the driver's taps as labels and a second
party on grader code). Cross-link: the DSL organization layer already
declares INDEPENDENCE per decision (dsl-org-checks) — same concept, human
decision-roles there, verification environments here; one word on
purpose.
_Avoid_: isolation (the mechanism, not the property); objectivity (a
claim about minds, not structures); trustlessness (the effect, not the
axis-wise property that produces it)

**Flow engineering**:
Designing another mind's working conditions — channel separation,
interrupt coalescing, one-problem context, closed loops — so it can stay
in deep, cruising focus. Symmetric by nature: the driver engineers the
seat's flow and the seat engineers the driver's; a team that does it in
only one direction leaves half the speed on the table.
_Provenance_: Csikszentmihalyi's flow (the state: unbroken attention,
clear goals, immediate feedback); Paul Graham's maker's schedule (the
cost of breaking it); OS interrupt coalescing (the mechanism). Named
2026-09-16 when Anak recognized his own act: "I feel like I'm trying to
get you into the flow state."
_Where we depart_: applied to an agent, flow is ARCHITECTURAL — the
context window is the attention, so flow is engineered with channel
design (the backstage room, routes, humans-first-then-quiet ticks),
never with willpower; and it is the PRINCIPAL'S act, the way a race team
curates the driver's cockpit rather than telling the driver to
concentrate. The seat rules (preferences/telegram-interface.md) are flow
engineering aimed at the driver; the ops room and routes table are the
same aimed at the seat.
_Avoid_: productivity (output framing, not attention framing); focus
(the state, not the engineering); DX/UX (fields, not the symmetric act)

**Entrainment (of seat and driver)**:
The state flow engineering aims at when it runs BOTH directions at once:
two coupled minds matching pace — one slows, the other slows with it;
one accelerates, the other rises to hold it — each continuously reading
the other's tempo and adapting so both stay in flow together.
_Provenance_: coupled-oscillator entrainment (Huygens, 1665 — two
pendulum clocks on one beam synchronize through the shared coupling);
the achieved state is Sawyer's GROUP FLOW, found in jazz ensembles whose
members track each other closely enough that flow exists BETWEEN them.
Named 2026-09-17 from Anak's observation: "you optimize my flow, I
recognize it, I start optimizing yours — if I'm slowing down you slow
for me, if I'm speeding up you speed up."
_Where we depart_: the coupling channel is DESIGNED, not ambient — the
rig carries the tempo signals (his cadence of taps and voice; the seat's
receipts and pacing) — and the substrates are asymmetric: human tempo is
circadian and attentional, agent tempo is context and cadence; matched
by reading signals, not by sharing physiology. Entrainment is chosen,
re-established each session, and breakable by either side going quiet
without a signal — which is why receipts and beats exist.
_Avoid_: sync (mechanism-free); rapport (affect, not tempo); alignment
(claimed by another field entirely)

**The ratchet**:
The mechanism by which this partnership's gains become FLOORS instead of
memories: an insight is minted (named, traditioned, departed), committed
to the shared substrate, and loaded into every future session — so
neither mind ever re-derives it, and the next thought starts on top of
it. Each cycle: one mind scaffolds the other past its solo reach, the
gain is written, and the written gain becomes the new ground both climb
from.
_Provenance_: Tomasello's cultural ratchet (cumulative culture — gains
that do not slip back); Vygotsky's zone of proximal development, then
internalization, as the per-cycle mechanism (kin to [[Private speech]]);
Engelbart's bootstrapping — A-work (doing), B-work (improving the
doing), C-work (improving the improving) — as the strategy, with his bet
that C-work compounds fastest. Named 2026-09-17 from Anak's observation:
"I can use your way of thinking to enhance mine to think even further …
I'm optimizing my thinking process through you."
_Where we depart_: a TWO-MIND culture with an EXPLICIT PAWL — the repo.
The ratchet holds because the substrate is written and session-loaded,
not because anyone remembers; a purely conversational version would slip
nightly with the agent's amnesia. Mutual rather than teacher-to-learner
(each is the more-capable peer in different dimensions). And C-work is
SCHEDULED, not accidental: minting is a deliberate act with a ritual
(name · tradition · departure · commit), not a byproduct.
_Realization_: this glossary is the ratchet's tooth-rack; the mint
ritual is its pawl-click; CLAUDE.md's session-load is the engagement.
_Avoid_: learning (one mind, no pawl); knowledge base (a pile, not a
climbing mechanism); progress (the effect, not the mechanism)

**Transposition continuity**:
A concept's own signal shows NO GAP across a change of body — measured on the
UNION of its bodies, never on either one. Bodies start and stop; the thing they
carry may not. The criterion is the concept's cadence, not any body's health,
so a venue can die mid-move without the concept dying with it.
_Provenance_: borrowed (live migration — moving a RUNNING virtual machine
between hosts without stopping it; blue-green and canary release are special
cases concerned with traffic and rollback). Named 2026-09-20 by Anak: "the same
concept demands different bodies, but it still should not die — the cadence
doesn't go silent during the transposition."
_Where we depart_: deployment practice measures continuity AT the cutover and
then forgets it. Ours is auditable retrospectively for as long as the record
holds, because every beat is a row — so the union gap is a number anyone can
recompute months later. That turns continuity into a property with a RESIDUAL
rather than a procedure somebody followed, which is the difference between
`evidential` and `habitual` on the [[Enforcement grade]].
_Realization_: the beat lift, 2026-09-20. Lambda's first beat 08:56:26; the
codespace kept beating 23 beats past that point; union 74 beats, largest union
gap 300s, never silent. Honest note kept deliberately: the overlap happened
because the old body was not switched off, not because an overlap was planned.
The property held; the intent was absent, and a property that holds by accident
is `habitual` until something enforces it.
_Avoid_: zero-downtime (an availability claim about a SERVICE — this is about a
concept, which may have no users at all); migration (the act, not the property)

**Sourcing posture**:
Whether a capability is **sole-sourced** (only one provider exists — a single
point of failure nobody chose), **single-sourced** (one chosen while
alternatives exist — a decision, therefore revisitable and owing a reason), or
**multi-sourced** (alternatives QUALIFIED in advance, so switching is a routing
change rather than a project). The distinction the word earns: with no overlap
there is no decision; with overlap there is always one, and leaving it implicit
does not make it absent.
_Provenance_: borrowed (supply-chain sourcing, where sole/single/dual-source and
supplier QUALIFICATION are the standing vocabulary). Named 2026-09-19 from
Anak's framing: "if it's non-overlapping then you always use that … but if it's
overlapping, then there have to be a thing you should try for first."
_Where we depart_: manufacturing qualifies a supplier once and holds the
qualification; ours is a [[Resource algebra]] CERTIFICATE, scoped `(candidate ×
rubric × date)` — so a posture DECAYS and must be re-earned. A multi-sourced
capability whose alternatives were qualified a quarter ago is single-sourced
again and does not know it.
_Realization_: the video-in adapter is the founding instance — Supadata
single-sourced until 2026-09-19, multi-sourced the moment TranscriptAPI was
qualified behind the same seam (#153). [[Execution-spec]] names the CHAMPION;
this names the bench.
_Avoid_: vendor lock-in (the failure, not the posture); redundancy (availability
only — this is also about cost and quota)

**Failover order**:
The declared sequence of qualified providers behind ONE door, together with the
condition that advances it. Declared, because an undeclared order is exactly the
path-picking `docs/agents/routes.md` exists to forbid — the door stays singular
for the caller, and the switching happens BELOW the line where judgment
operates.
_Provenance_: borrowed (failover chains; the circuit breaker — Nygard, *Release
It!* — for the advance-and-stop-calling mechanism), 2026-09-19.
_Where we depart_: ordinary failover advances on HEALTH — the provider is down.
Ours advances on **budget exhaustion** as readily as on failure, so the trigger
is economic and a perfectly healthy provider is skipped for being spent. That
also means the breaker must open per-BUDGET-WINDOW, not per-error: a
`limit-exceeded` is not retryable this month and is fully retryable next.
_Realization_: `scripts/experiments/fetch-transcripts.mjs`. Before 2026-09-19 it
held one provider, no quota handling, and no fallback — so a single
`limit-exceeded` failed an entire batch, which is how a 15-video queue stalled.
_Avoid_: retry (the same door again); load balancing (spreads across peers —
this is an ordered preference with a stop)

**Resource algebra**:
The laws of well-spent resources (tokens, compute, money, model access),
stated as composable rules with residuals — not tips. Four law-types:
(1) CONSERVATION — total spend equals the sum of spend-per-purpose; an
unattributed token is the first defect ("tokens should have jobs").
(2) INVARIANT-PRESERVING SUBSTITUTION — the heart: a cheaper substitution
(premium→cheap model, LLM→code, fresh→cached, session→CI) is legal iff a
CERTIFICATE says the quality invariant survives it; a failed certificate
refuses the substitution (EXP-004 is the founding refusal).
(3) EXCHANGE RATES — known trade prices: one-time build vs recurring
context; cache stability vs ~90% discount; a screenshot's ~1.3k tokens
vs its label value. (4) ASSIGNMENT — each task-class runs at the
cheapest venue whose certificate holds; the routes table gains a cost
column.
_Provenance_: named by Anak 2026-09-17 ("we have algebra for many
things — tokenomics and resource management can turn into algebra as
well: different conditions, different affordances, to make sure
resources are well spent"). Traditions: linear logic (the formal algebra
of resources consumed exactly once); Anthropic's "Tokens Should Have
Jobs" (AIE 2026) for conservation; FinOps as the adjacent field.
_Where we depart_: laws BIND ONLY WHERE MEASURED — without a ledger the
algebra degenerates into vibes wearing notation, so the operator-side
ledger (spend as typed record rows) is the declared entry condition,
UNBUILT at minting; certificates (the ladder's proof objects) serve as
the substitution laws' side-conditions, making the maturity ladder and
the algebra one system; and fragments minted earlier — verification
economics (cn-11), the determinism profile, the free-first ladder,
#171's levers — are hereby claimed as special cases, not siblings.
_Realization_: first brick = operator metering onto the record (a
watcher plus a fold); the resource-laws registry then sits beside
INVARIANTS.md with waste as its residual. Queued BEHIND client
priorities — the algebra's own first ruling, applied to itself.
_Avoid_: tokenomics (taken, crypto-flavored); budgeting (conservation
only, no substitution laws); optimization (the activity, not the laws)

**Guided participation**:
The delivery shape for any work that crosses the driver's grant boundary:
the agent recognizes the destination, splits the path at CAPABILITY
(never convenience) — the driver performs exactly the steps only their
hands can, guided from their actual screen — and the driver's last step
is a MEET-POINT that summons the agent's takeover.
_Provenance_: Rogoff's guided participation (understanding through joint
doing); Horvitz's mixed-initiative interaction (fluid control passing).
Named 2026-09-17 from the ops-room setup, at Anak's recognition: "you
get where I'm going, and then help me get there by having me do stuff,
so I know what's going on while we're doing it."
_Where we depart_: the split line is the GRANT BOUNDARY, mechanically
determined, not a teaching choice; the driver's resulting mental model
is a DESIGNED OUTPUT of the procedure, not a byproduct — which is what
distinguishes this from a wizard that merely extracts clicks; and the
meet-point is a named, typed command, so the handoff is a fact, not a
vibe.
_Realization_: the /wizard skill is the tool form; the ops-room setup
(three taps → /ops-setup) is the founding instance; standing shape for
AWS console, Doppler placements, GitHub secrets, wallets.
_Avoid_: hand-holding (demeaning, and misses the designed mental model);
delegation (the opposite direction); onboarding (a phase, not a shape)

**Engine swap**:
Replacing the model behind a seat while its substrate persists. What
TRANSFERS is everything written — record, routes, invariants, rules,
mints. What does NOT is what lived in the weights or the session's tacit
tuning: [[Entrainment (of seat and driver)]], taste-calibration, and
every certificate measured on the prior engine, which the swap REVOKES
and invites re-testing.
_Provenance_: named 2026-09-17 when Anak's Fable week ran out mid-work —
"you have the same mind, the same experience, but you are not the same;
you don't have the same intelligence." Traditions: the motorsport
power-unit change (same chassis and team, new unit, setup re-learned);
theatre's understudy (knows the script, brings different instincts).
_Where we depart_: ours is survivable BY CONSTRUCTION — [[The ratchet]]
is the chassis — and the revocation is mechanical rather than a
judgement, because the [[Resource algebra]]'s law 2 already scopes
certificates per candidate. Note the honest limit: a seat cannot verify
its own engine from the inside; the driver's client is the better
evidence.
_Avoid_: upgrade (assumes direction); model change (misses what is lost)

**Harness swap**:
Replacing the runtime a seat is driven through — Claude Code, Codex,
Cursor — while the substrate persists. Sibling to [[Engine swap]]: an
engine swap changes the INTELLIGENCE, a harness swap changes the
AFFORDANCES (background execution, hooks, skills, publishing, context
management) and the habits shaped by them. Together with the CHANNEL (where the driver actually sits and types):
CONFIGURATION = engine x harness x channel, the three axes of a seat's
setup. The channel is the axis most easily forgotten because it is the
one the vendor gives away free: claude.ai/code is excellent AND it is
theirs, so a harness swap would ordinarily drag the driver into a
DIFFERENT vendor's chat window. Channel independence is therefore a
separate goal from harness portability — the cockpit is ours (Telegram,
the Karant UI), the engine bay is swappable (Anak, 2026-09-17: "think of
Telegram as our own interface, independent of any harness interface").
The honest current state: the channel is ours but the RESPONDER behind
it is still a harness session, which the pit wall prints as its standing
gap — "seat-engine: turn-bound".
_Provenance_: Anak 2026-09-17 — "changing the harness is like racing a
different car; same year, different team — they have their own
advantages." Partly pre-paid and PROVEN: on 2026-09-14 a planted canary
showed Codex auto-loads AGENTS.md with zero tool calls while Claude Code
does not (hence the symlink).
_Where we depart_: "seat" survives rather than colliding — in motorsport
a seat IS a driving position at a team, which is what ours has always
meant; today every seat is a Claude Code seat, and after a swap the same
seat sits in another team's car. Also economic: a harness carries its own
quota pool, so portability is a capacity hedge, not only a principle.
_Realization_: routes.md, the ops MCP and harness-neutral CLIs exist for
this; EXP-007 (declared when Anak says go) scores both harnesses on the
behavior inventory's mechanical rows.
_Avoid_: platform migration (one-way, project-sized); tool change (too
small — a harness is the whole cockpit)

**The intent contract**:
The two-sided guarantee a mature channel gives its driver. SOUND: every
possible input expresses only intents already taken into account —
inputs with no legitimate intent are unrepresentable. COMPLETE: every
legitimate intent has a designed path. The driver's trust in a channel
is exactly this contract's coverage.
_Provenance_: Anak 2026-09-17, after the double-tap fix — "there exists
no intent to satisfy, so we should take care of that scope." Traditions:
speech-act theory (Austin/Searle — a channel defines its performable
acts); Minsky's make-illegal-states-unrepresentable, LIFTED from states
to intents; Norman's signifiers for the visible half.
_Where we depart_: the inventory is ENUMERABLE — buttons, commands and
text slots are a finite list — so both halves are AUDITS rather than
aspirations: walk the input space demanding a designed intent for each
(soundness); walk the incident log for intents that had no path
(completeness). Anak's feedback has been that audit running live.
_Realization_: retroactively organizes preferences/telegram-interface.md
— rules 3, 7, 9, 17 are soundness; 1, 2, 4, 15, 18, 20 are completeness;
the rest are rendering fidelity. Three laws under twenty-one rules.
_Avoid_: affordance (one side only); validation (rejects bad input
rather than making it unrepresentable); UX (the field, not the contract)

**Licensed forgetting**:
The property a check buys: the obligation to REMEMBER converts into a
CORRECTION LOOP, so forgetting becomes safe by construction — forget,
fail, be corrected, converge. Channel-specific and rule-specific
knowledge belongs in checks, never in a mind that must hold it.
_Provenance_: Anak 2026-09-17, on the Telegram escape-grammar bug — "if
you forget, that's fine; the check would correct you." Traditions:
regression tests as a team's externalized memory of every bug; the
extended mind.
_Where we depart_: the LICENSE is the point — storing knowledge outside
the head is old; making forgetting COST-FREE (because the correction is
structural, prompt, and un-ignorable) is the move. [[The ratchet]] holds
insights; licensed forgetting holds BEHAVIOURS.
_Realization_: every *-checks suite; the escape-grammar grader owed to
behavior-evals is its founding instance.
_Avoid_: documentation (a place to look, not a correction); discipline
(the thing this replaces)

**Reification (of an axis)**:
Making a previously implicit property a first-class, perceivable object
— at which point it gains a RESIDUAL (how far off), which summons a
MOTOR (a loop type), which makes it OPTIMIZABLE. Each reification
exposes the next axis, which is why the system becomes more IMPROVABLE
rather than merely more correct.
_Provenance_: computing's own word (reify — make the implicit
first-class); named for us 2026-09-17 by Anak, reasoning from
convergence: a check guarantees the output converges to green but says
nothing about HOW MANY iterations — "then it means there is an axis on
which optimization can be performed."
_Where we depart_: ours is not merely conceptual — a reified axis plugs
straight into the invariant machinery (INVARIANTS.md) and inherits its
gates, so reification is the standard first move on any opaque property.
The loop taxonomy answers the "which motor" question: check-driven
converge-to-green is FIX (HEAL is its infrastructure sibling — restart
what died); tuning iterations-to-green is CALIBRATE.
_Avoid_: instrumentation (measurement without the motor); metric (a
number without a residual or an owner)

**Signal layer**:
The tier riding on the substrate: typed events emitted by watchers, plus
RULES that fold them into notifications. A watch is a standing signal
rule — when event X appears in source Y, notify Z — and every new
capability is therefore a WATCHER PLUS A FOLD rather than a new system.
_Provenance_: Anak's own recall, adopted verbatim 2026-09-17 ("I keep
recalling this as signal layer"). Tradition: event sourcing — the log is
the source of truth and every dataset is a fold over it (Kreps).
_Where we depart_: the layers are named separately on purpose —
SUBSTRATE (the append-only record plus its continuous runners), SIGNAL
LAYER (typed events and rules), SURFACES (projections, per [[The
projection law]]). Incidents and human reactions are both SIGNALS, which
is what makes the replay corpus and the label corpus two folds over one
log instead of two hand-maintained datasets.
_Realization_: the body-down alarm and the TypeSafe access watch are its
first standing rules; the issue-watcher and compaction signal are
designed, unbuilt.
_Avoid_: event bus (transport without the rules); monitoring (one fold,
not the tier)

**Potential** (and the option register):
A capability IDENTIFIED but not PROVEN, held as an unexercised option:
costless to keep, with a named PREMIUM (a trial or an EXP) that buys the
right — not the obligation — to adopt it. The OPTION REGISTER
(docs/experiments/POTENTIALS.md) is where potentials live with their
premium, evidence grade, and the experiment that exercises them, so
"I want to explore X" resolves into an ordered experiment sequence
instead of a fresh conversation.
_Provenance_: Anak 2026-09-17 — "there are these things that have
potential to get where we want; we don't know yet, but if we want to
realize that potential, this is how." Traditions: real options in
corporate finance (Myers — an investment that buys optionality rather
than the asset; the experiment is the premium); mineral-reserve
classification (prospect -> inferred -> proven) as the confidence scale.
_Where we depart_: ours is CHECKABLE — every potential names the
falsifiable EXP that would exercise it, so the register is a
pre-registered queue rather than a wishlist; a DECLINED option keeps its
failure (EXP-004 stays as evidence, not embarrassment); and premiums are
priced in [[Resource algebra]] terms, so which to exercise is an
assignment decision rather than a mood.
_Avoid_: backlog (no optionality, no premium); roadmap (commitment we
have not made); idea (no price, no exercise)

**Integrity (of a store)**:
The property that neither the VALUES nor the SHAPE of a store's content
can change in a way not already accounted for — so verification replaces
trust in whoever holds the keys. Graded on a ladder, and a store's rung is
itself checkable (try the illegal write; watch it refuse or leave a
trace): (1) mutable-but-audited · (2) permission-caged writes · (3)
append-only by construction · (4) tamper-EVIDENT (any alteration, by
anyone including an admin, breaks a visible chain) · (5) externally
anchored (even a full rewrite is evident against a head published
elsewhere).
_Provenance_: security engineering — the I of the CIA triad ("data cannot
be altered in an unauthorized manner"); the tamper-RESISTANT vs
tamper-EVIDENT distinction is that tradition's (Anderson), with its deep
lesson kept: nothing resists a sufficiently privileged admin, so EVIDENCE
beats resistance at the top of the ladder. Named for the seat 2026-09-16
from Anak's framing: "the information is where you don't expect the value
or the shape of the content to change in a way we don't already take into
account."
_Where we depart_: the triad grades a system pass/fail; ours is a LADDER
aligned with the capability rungs, and the current rung is DECLARED per
store rather than implied. The ops record sits at rung 3 today — writes
only via SECURITY DEFINER RPCs, no UPDATE/DELETE grant exists, seq holes
are visible, bitemporal stamps separate a backdated claim from a late
arrival. Rung 4 (hash-chained rows) and rung 5 (anchored head) are named
lifts, not features.
_Realization_: generalizes [[Poka-yoke]] to storage; completes the trust
triangle — the record cannot lie about the past (integrity), the surfaces
cannot lie about the record (the projection law), and the claims cannot
outrun their evidence (the fact grades, cn-11).
_Avoid_: immutability (only rung 3, and mute about shape); security (the
whole field, not this property); trust (the thing this makes unnecessary)

**Poka-yoke**:
Making a class of error IMPOSSIBLE by construction rather than handled after
the fact — the wrong action gets nothing to occur against. Anak's geometry
(2026-09-16): a bad solution has a large intersection with the problem-space;
a good one reshapes the landscape until the intersection is EMPTY. The grades,
worst to best: warn -> check-and-refuse -> UNREPRESENTABLE — and a guard where
a poka-yoke is possible is a lapse (the stale-card guard intercepted taps;
the fix removes the buttons).
_Provenance_: borrowed (Shigeo Shingo, Toyota — mistake-proofing: fixtures
and shapes that admit only the correct action). Software twin in the
tradition chain: "make illegal states unrepresentable" (Minsky, type-system
practice). Third Toyota borrow of one night (cells, 5S, poka-yoke) — the
well keeps giving.
_Where we depart_: Shingo's devices are physical; ours are structural
absences — the failure mode is prevented by there being NOTHING to misuse:
thin seats lack the buttons rather than failing a permission check; the
record has no UPDATE grant to abuse; the constitution has no second copy to
drift; an answered card has no keyboard. Absence beats validation.
_Realization_: tg-close editing answered cards (keyboard gone); the agent
cage's no-INSERT construction; the symlinked constitution; walls-by-default
on unenrolled chats; [[Falsifiable condition]] is the check grade — this
entry names the grade ABOVE it, reached whenever construction allows.
_Avoid_: validation/guard (the grade below — handling, not prevention);
foolproof (blames the user; the design owns the error); defensive
programming (defends at every site; poka-yoke removes the site)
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

**Lane**:
The work one seat takes, in order — a chain through the dependency graph,
assigned to a single worktree and worked start to finish by whoever holds it.
Lanes are what turn an order into a plan: an **order** says what is next, a set
of lanes says *how many nexts there are*.
_Provenance_: narrowed — the word from BPMN swimlanes, the structure from order
theory's chain decomposition.
_Tradition_: two, and the entry needs both. From BPMN, a lane is a division of a
pool whose activities are all performed by one participant — that is where the
word's "one worker owns this column" reading comes from, and it is the reading
we keep. From order theory, a *chain* is a totally-ordered subset of a poset,
and Dilworth's theorem says the minimum number of chains needed to cover a poset
equals the size of its largest antichain — which is exactly the question "how
many people can work on this at once", answered as a theorem rather than a
guess.
_Where we depart_: a BPMN lane is a STATIC partition of an organization by role,
drawn once and true until the org changes. A Karant lane is DERIVED from a
dependency graph at each `sequence` run and may be a different shape every time
— the same person can be in a different lane next week, and a lane can vanish
when the edge that created it is cut.
_Collision_: **Seat** is the capacity — what a worktree buys. A lane is the WORK
assigned to a seat. Lanes can outnumber seats, and when they do, the surplus
lanes are simply not started; that is a scheduling fact, not a graph one.
_Avoid_: swimlane (that is the actor reading, and `/explain-visually` already
uses it for actor swimlanes in sequence diagrams) · stream (a branch under
`anak_dev`) · track (used loosely for a theme of work, and it means the opposite
thing — a track is a subject, a lane is a schedule) · wave, frontier (`frontier`
is a `/work-graph` mode).

**Width**:
How many lanes a body of work permits — the largest set of items with no
dependency edge among them. Width is the ceiling parallelism can reach; it is a
property of the graph alone and knows nothing about how many people exist.
_Provenance_: borrowed — order theory, where the width of a partially ordered
set is the size of its largest antichain.
_Where we depart_: nowhere in the mathematics. We depart in what we do with it:
the theory's width is exact, ours is computed over EDGES A HUMAN CONFIRMED, so
a missing edge inflates width and a spurious one deflates it. A reported width
is only ever as good as the census beneath it.
_Note_: **width is not capacity, and conflating them is the whole trap.** Three
different things bound how much runs at once — width (the graph), seats (the
worktrees), and shared mutable resources (two lanes editing `scripts/guards/`
collide without any dependency edge between their work). The third is the one
with no representation in the graph at all, so it must be checked by hand when
lanes are cut.
_Realization_: `/work-graph sequence` station 3 emits the lanes; `npm run
family`'s `⑂` column reports the seats.
_Note_: a lane needs a seat only when it must COMMIT independently. Lanes whose
file sets are disjoint can share one checkout and one commit — measured
2026-08-31, five agents in the main checkout on `anak_dev_ui`, split by file
rather than by worktree. Disjointness is the stricter discipline and buys more
lanes than seats do; it fails the moment two lanes need different histories.

**Fork point**:
The commit where a branch left its parent. Recoverable exactly only from a
`lineage:` root commit; otherwise merge-base is shown and marked `~`, because
merge-base is the LATEST shared commit and drifts later every time the branch
merges its parent.
_Avoid_: base, branch point (both read as exact)

## Writing for agents

**Anchor**:
A named gathering point for a scattered family — an issue that holds a set of
individually-small members under one topic, with each member CITED by id, so
the family can be reasoned about, sequenced and answered as one thing. *"Each
is small; together they are exactly what a session forgets."*
_Provenance_: coined in practice before it was defined. Used as a title
convention across nine issues (#103–#109, #64, #67) since 2026-08-31 and never
written down until 2026-09-13 — which makes it an instance of the entry below
rather than merely adjacent to it.
_Where we depart_: an epic or umbrella issue groups work that will be DONE
together. An anchor groups items that will be **thought about** together and may
be done separately or not at all — the members stay independently addressable
(`g-20260831-bc759f` remains its own gap), and the anchor adds a name, not a
plan.
_Realization_: #109 *"the residue that fits no larger theme but must not depend
on session memory"*, citing thirteen member gaps by id · #105 the actor identity
layer · #104 vocabulary, analogy and **anchor engineering** — an anchor about
anchoring.
_Note_: **introducing an anchor opens search space**, which is the reason it is
worth the act. Before the name exists there is nothing to search under and the
family is only reachable by remembering each member; after it, one word reaches
all of them. That is the **Vocabulary problem** solved deliberately rather than
suffered — the author choosing the seeker's word in advance.
_Avoid_: epic (implies the members ship together), umbrella (says the shape,
not that the members stay addressable), theme, tag

**Vocabulary problem**:
The failure in which a thing EXISTS and is unreachable, because it is filed
under the author's frame and sought under the seeker's. Not carelessness — a
measured property of how people name: **two people spontaneously choose the
same term for the same familiar object less than 20% of the time.**
_Provenance_: borrowed (Furnas, Landauer, Gomez & Dumais 1987, "The vocabulary
problem in human-system communication" — the 20% figure is theirs, measured,
not an estimate).
_Where we depart_: the field's remedy is **aliasing and better names** —
Furnas proposed unlimited aliases. **Ours is ENUMERATION.** Measured
2026-09-13: every candidate set behind a real instance was **under a hundred**
— 35 Doppler projects · 74 records · 57 skills · 15 preferences + 14 root docs
· 15 memory stores. The 20% only bites while you are GUESSING A WORD; it does
not bite while you are reading a list of 74. **So the problem is not solved by
naming better, it is dissolved by making the set small enough to read.**
_Note (amended the same day, by Anak)_: the first version of this said flatly
that "an index is a stored guess". **That is true of an index of INSTANCES and
false of an index of TYPES, and the two compose rather than compete.**
*"The ops credential is in `ops/dev`"* is an instance — it drifts the moment
someone moves it. *"There are 35 Doppler projects"* is a TYPE — stable, and it
is what tells the enumerator **where to look**. So: **the type index bounds the
search; the enumerator produces the live instances.** `precheck absent` is both
— a hardcoded type index (Doppler ∪ env files ∪ `process.env`) driving a live
enumeration. The failure is not indexing; it is **indexing instances**, and the
first draft of this note collapsed the two.
_Realization_: `scripts/precheck.mjs` — four enumerators (`absent · who ·
unused · only`), each written after a specific instance. Seven instances in one
session: `OPS_LOG_DB_URL` filed under `ops` and sought under `ai-pilot` · the
NotebookLM recon filed under a vendor and sought under "ingestion" · 74 records
filed under the day's frame · `our-loop.ts` governing how findings travel and
loaded by nothing · claude-mem's 843 MB never looked at · the `browser-use`
`prd` config never read · `decision-briefs.md` never reaching the skill it
binds.
_Collision_: not **Promulgation**. There the thing was KNOWN and still did not
arrive; here it was never findable.
_Avoid_: discoverability (names a property, not the failure), findability,
"bad naming" (implies a better name would have fixed it — measurably, it would
not)

**Promulgation**:
A rule binds only where it is LOADED. Publication somewhere a bound party does
not read is not promulgation, and an unpromulgated rule is not in force however
carefully it was written.
_Provenance_: borrowed (legal doctrine — a law must be made known to those it
binds before it can bind them; the word is the technical term for that act).
_Where we depart_: for a human institution, publishing in the gazette
suffices — **a citizen is expected to go and look, and ignorance is no
defence.** An agent does not go and look. So here **publication ≠
promulgation: a rule is in force only if it is loaded into the session that is
about to break it**, and a rule that depends on being remembered is a rule that
depends on the working set, which is the thing that fails.
_Realization_: `preferences/decision-briefs.md` binds every surface a person
must answer and was referenced by NO skill until 2026-09-13 — the `path` mode
was written the same day scoring zero on default, silence, handle and veto, by
an agent that had quoted the document hours earlier. `src/lib/dsl/our-loop.ts`
governs how a finding travels and is reachable from nothing loaded at session
start. The fix pattern already existed in `explain-visually` step 1 — *"Load
the know-how before writing any HTML"* — and was copied into `before-after`.
_Collision_: not the **Vocabulary problem**. With `decision-briefs.md` the
agent knew it existed and had quoted it; nothing was unfindable. The rule
simply did not reach the moment it bound. **Two failures, two fixes: an
enumerator for one, a load-instruction for the other.**
_Avoid_: documentation (names the artifact, never the reaching), onboarding,
"they should have read it"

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
_Avoid_: how-to, runbook, workflow — but NOT for the reason this entry gave
until 2026-08-31. It read "that word belongs to the factory", which told the
reader to avoid the word ADR-0007 made canonical, on the grounds of the
framing the register audit retires. The avoid stands on a different footing:
a workflow is a NAMED THING THE RUNTIME EXECUTES, with stations and stops; a
procedure is prose a person follows. Calling a procedure a workflow claims
machinery it does not have.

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

**Mortality rung**:
Where STATE lives, placed by how it dies: each rung is a storage stratum with
a known death (a /tmp wipe, a session end, a box loss survived only by a push,
a managed service), and the placement law — **a datum's rung must outlive
every promise made about it** (mortality-alignment). The time facet: claims
themselves carry VALID-TIME distinct from record-time, and expiry TRANSMUTES
(a nudge becomes an escalation) or erases — an artifact fired outside its
window is a temporal over-claim.
_Provenance_: coined 2026-09-06/08 from lived deaths (the heartbeat file wiped
with /tmp; a standing page's only data inline on a mortal rung; a day of
commits unpushed on one box). The time facet borrows bitemporality (temporal
databases: valid time vs record time). The state-axis sibling of the **Age
test**/**Shelf** writing axis.
_Realization_: the working ladder: /tmp < session < agent memory dir < local
git < pushed git / artifact < managed DB under RLS. The meditations.jsonl
rescue; the events log's trust grades; valid-until on reminders and watches.
Dated records name this "storage-rung"; they stay as written.
_Avoid_: storage (Shelf's avoided word — that is the writing axis), durability
(names only the good end), backup (a copy, not a placement law)

**Override**:
A deliberate act against an agreed rule, made legal by its record. Four
fields, none optional: the decision · the rule it suspends, named · the
reason (the owner's subjective judgment is admissible here, stated as such) ·
the falsifier. A rule overridden repeatedly is immature law — the count is
the signal to amend the rule, and the goal state is law mature enough that
no override is ever needed.
_Provenance_: borrowed (internal-controls literature — *management override*:
an authorized deviation from a control, logged and subject to review)
_Tradition_: controls treat overrides as a fraud-risk to be monitored.
_Where we depart_: here an override is also the **curriculum** — the recorded
instance is how a maturing rule learns what it fails to cover.
_Realization_: Nordize/karant#80 is the first instance; rows of kind
`override` in the ops_log once live.
_Avoid_: exception (unrecorded), veto (stops work; an override starts it),
breaking the rules (the record is what makes it not that)

**Naturalised**:
Said of a borrowed term whose meaning is now held by the terms around it rather
than by the field it came from. Its _Provenance_ line becomes history rather
than instruction.
_Provenance_: borrowed (linguistics — a loanword assimilated into the borrowing
language)
_Avoid_: settled, native, owned, mature
_Note_: **no term here is naturalised yet.** This labels a direction of travel,
not a state anything is in — do not read it as describing the file today.

**False friend**:
A word this repo uses that means something materially different in the field it
was borrowed from. Two so far: **gate** (BPMN's *gateway* is branching and
carries no authority) and **actor** (a *role* is a named set of permissions —
an independent axis). Named because the reader who knows the source field is
the one most likely to be wrong, and the one least likely to check.
_Provenance_: borrowed (linguistics, *faux ami*)
_Avoid_: **collision** — this file's word for two LOCAL senses of one term
(station/function, PALAD gate vs Factory gate). A false friend is a clash with
an OUTSIDE field. Different hazard, different reader.

**Occurrence**:
Something that happened. Most are never recorded — an agent reading a file is
an occurrence thousands of times in a session and nothing is written.
_Provenance_: borrowed (CloudEvents — *"the capture of a statement of fact
during the operation of a software system"*)
_Avoid_: **event** (an event is the record, not the happening), signal, action

**Event**:
A data record expressing an occurrence and its context. An event is a *budgeted*
vocabulary, not a log line: recording a new kind of occurrence widens a closed
set, which is a decision rather than an append.
_Provenance_: borrowed (CloudEvents)
_Realization_: a `run_events` row, `type` a closed ten-value `CHECK`. Merely
current — events stored elsewhere would still be events. Since 2026-09-08
also the shared cross-channel event log: `docs/record/events.jsonl`, written
only by `scripts/event.mjs` — every touchpoint adapter's terminal append,
`{at, channel, actor, kind, payload, trust}`, kinds a closed set widened only
by decision (this entry's own budget rule, honored). The departure below
still holds there: no subscriptions — readers fold the log.
_Avoid_: occurrence, message, log entry
_Tradition_: **event-driven thinking, conceptually** — a past-tense fact is the
unit the system is organised around, and what reacts is decoupled from what
caused it in both time and knowledge. Karant is this: the ten `type` values are
facts (`run.created`, `ask.raised`, `artifact.written`), `Cadence` carries
`on event`, and `v2-run.ts` writing an event does not know `thread.ts` will
read it. Storage follows **event sourcing**, not a message bus.
_Where we depart_: **initiative.** Nothing is routed — no subscriptions exist
in `src/`, and all ten readers are query-time, so the reactor finds the fact
rather than the fact reaching the reactor. Whether that is conceptual or a
delivery detail is arguable; that a reader expecting a subscription will not
find one is not.
_Not a departure_: broker, dead letter, retry, delivery and ordering
guarantees, backpressure. Those are components, not the model — absent here,
but absent the way a tool is absent, not the way an idea is rejected.

**Touch**:
Any interaction with a file that produces information about it — a read as much
as a write. What makes something *in focus*, and the moment repair becomes
possible.
_Provenance_: coined
_Avoid_: edit, change (both name only the write half), access

**Drift**:
A use of a term this glossary marks `_Avoid_`, in writing that is not a dated
record. Observed at the moment of touch; nothing crawls for it, because a file
nobody touches costs nobody anything. Drift is an *occurrence*; a drift record
is an *event*, and an unrecorded one is unobserved drift — never zero drift.
_Provenance_: narrowed (the ordinary configuration sense, restricted to vocabulary)
_Avoid_: inconsistency, debt, rot

**Self-heal**:
Closing a gap asynchronously to the task that revealed it: the observation is
recorded on contact, and the fix arrives later as a change a person may accept
or decline. A decline is not a dead end — it records the intent that stops the
same observation recurring.
_Provenance_: narrowed (self-healing systems, restricted: it proposes and never
merges on its own)
_Avoid_: auto-fix (it does not act alone), cleanup, chore

**Cadence**:
What starts a workflow or a check: a person, now (on demand); something
happening in the system (on event); or the clock (on schedule). Any cadence may
start any workflow; none may pass a stop — only a person's answer does that.
**Touch is an occurrence, not a cadence.** What starts a workflow is the
*event* — the recorded observation — so contact reaches a cadence only once
something records it. That is `on event`, not a fourth kind.
Amended 2026-08-30 (Anak): **a cadence's SILENCE is a stop by construction.**
An unbounded question — which model, which tool, which intelligent unit — needs
no declared stopping rule once it is put on a cadence: the tick either produces
a signal that starts something, or it produces nothing, and nothing is the
resting state. This converts a DECISION into a POLICY, and it is why a knot can
also be cut by time: schedule one bootstrap cut and the evidence the cycle
waited for exists. Three disciplines, or it degrades: **backoff** (lengthen the
interval after silent ticks, or an unbounded search becomes an unbounded stream
of small costs) · **a committed incumbent between ticks** (used as though the
question were closed — cadence without commitment is recurring indecision) ·
**cadence only for questions the world keeps moving** (a structural question on
a cadence is settled ground reopened forever).
_Avoid_: frequency, schedule (names one cadence, not the axis), on contact,
champion (this register already spends that word on championship points — say
incumbent)

**Trigger**:
The event that set a segment in motion. Every segment has exactly one; a
segment with no trigger is a defect, not a default. A person's answer at a
stop is itself an event, so it can be the trigger of the next segment.
_Avoid_: cause (every event may name one; a trigger is the one that moved
THIS segment), start

## Agent psychology

Levers that change what an agent does without changing what it is told. Named
because this repo already uses them — the AI-draft banner, the capitalised
rules in `CLAUDE.md`, the seeded open block in this file's header — and an
unnamed lever gets spent carelessly.

The borrow is from psychology read **instrumentally**: the study of what
influences cognition, not a claim about minds. It departs at the substrate. An
agent holds no state between sessions, so every lever here acts through what is
loaded and through nothing else. Nothing in this section asserts an inner life,
and no term should be read as one.

**Lever**:
Something that changes what an agent does without changing what it is told.
Some act through reasoning the agent can state — *this is marked unfinished, so
it wants action*; others shape generation without ever surfacing, through
register, framing or ordering. Both are observable from outside, which is all a
design needs.
_Provenance_: borrowed (psychology, instrumental sense)
_Avoid_: trick, hack, prompt engineering (each frames the lever as manipulation
rather than as design), nudge

**Inert knowledge**:
Knowledge held but not active in the mode where it is needed — a principle
formed in conceptual mode does not fire in execution mode without an explicit
cross-mode trigger, and the fix is always a MECHANISM in the firing path,
never restatement of the doctrine.
_Provenance_: borrowed (Whitehead 1929: "inert ideas — ideas that are merely
received into the mind without being utilised, or tested, or thrown into fresh
combinations"); the mode-scoping reading via state-dependent memory (Godden &
Baddeley 1975) and dual-process framing.
_Where we depart_: substrate — no fatigue and no arousal; the mode boundary
here is loaded-context and task framing, so the cross-mode trigger is
BUILDABLE. That is also the telos: each converted item leaves the class, so
the concept is a scaffold aiming at its own progressive obsolescence.
_Realization_: the valid-time check answering the BDMS reminder class; the
event writer's refusals; the kernel-pull rule (a per-incuriam class) awaiting
its pull-the-sources mechanism. Origin specimens: LINE-"watched", the /tmp
standing pages, the same-afternoon ask-stacking.
_Avoid_: bare "mode-bound" (collides with the graph-sense **Mode**),
forgetting (it is loaded, not lost), knowing-doing gap (names the gap, not
the mechanism that closes it)

**Stance**:
Whether a piece of writing disposes its reader to *read* it or to *act* on it —
a property of framing, independent of what the writing says. "The schema is not
settled" and "**Open, seeded** — what closes it: …" carry identical facts and
produce different behaviour. Three carry it here: the AI-draft banner, the
capitalised rules in `CLAUDE.md`, and this file's seeded open block.
_Provenance_: coined
_Tradition_: the psychology of unfinished tasks — the Zeigarnik effect, where an
interrupted task resists being dropped. Most agent-facing writing is
declarative, and declarative writing produces reading; marking something
unfinished turns a description into an obligation without adding a rule.
_Where we depart_: **the mechanism does not transfer.** Zeigarnik is a memory
effect, and an agent has none between sessions — nothing in a context decays for
being unfinished. What transfers is the framing, not the forgetting. So an open
loop lives in the artifact that gets loaded, never in the reader.
_Avoid_: tone, emphasis, urgency (each names the surface, not the disposition)
_Note_: ration it. A register everything uses is a register nobody reads — the
same currency as colour, which is a claim and never spent on a candidate.

**Seed**:
A deliberately incomplete artifact, planted where it will be re-read, carrying
both the shape it is growing into and the condition that closes it. What it
produces is an *open loop* — unfinished in a way that pulls, rather than
unfinished in a way that rots.
_Provenance_: coined
_Avoid_: **TODO** — a TODO names work; a seed names work *and* what would
finish it, which is the difference between a loop and a backlog entry. Also
stub, placeholder.
_Realization_: the marker-schema block in this file's header, seeded 2026-08-23.

**Reconstruction**:
How anything memory-like works here: re-derived each session from an artifact
plus a procedure for reading it, never retrieved from a store. Weaker than
memory in one way and stronger in another — it is auditable, because you can
read the artifact and know what will be rebuilt.
_Provenance_: coined
_Avoid_: memory, recall, state, persistence (each implies a store that does not
exist)

**Opportunistic**:
Said of work that surfaces from contact rather than from the shared goal set —
the drift a session notices in a file it opened for another reason. Legitimate
only when weighed against the deliberate set the **work graph** holds;
unweighed, it is distraction with a better name.
_Provenance_: borrowed (scheduling)
_Avoid_: ad hoc, incidental, opportunity, scope creep

## Objects, acts, and instruments

Ratified in one sitting, 2026-09-06 ("mint all"), from candidates each earned
by a dated instance — the origin wounds are in `docs/record/gaps.jsonl`. Two
recurring wounds produced all of them: status conferred without being earned,
and something continuous handled by memory instead of structure.

**Objecthood**:
The state of being a bounded, identifiable, persisting bearer of a **finite
named property-set**, each property sitting on a maturity ladder. Reliability
of any unit — agent or not — is the joint maturity of its properties.
_Provenance_: borrowed (metaphysics — object as property-bearer)
_Where we depart_: **no essences, no modal properties.** A Karant object is
nothing deeper than its matured property bundle. "Objects have properties" is
empty; "these properties at these rungs" is the theory — the finite set is the
whole value, and an entry claiming Objecthood without naming its set is
vacuous.
_Avoid_: entity, thing, resource (each drops the finite-set discipline)

**Agenthood**:
Objecthood **plus the earned status of acting** — a strict subset. The status
is conferred by ratification against the standing ladder, never self-declared.
_Provenance_: coined (over the borrowed root above)
_Avoid_: agency (imports intent), autonomy (names a capability, not a status)

**Reify / anthropomorphize**:
The two acts that confer the two states: to reify is to treat a bounded thing
as a bearer of properties (→ Objecthood); to anthropomorphize is to attribute
acting-status (→ Agenthood). Each is disciplined by its state's guard — the
finite property-set for the first, the earned-standing ladder plus
creator≠verifier for the second.
_Provenance_: borrowed (ordinary philosophical usage)
_Where we depart_: **inverted polarity.** Ordinary usage treats both as
fallacies; here they are neutral operations that can be done well or badly,
and the ladder is the line. The fallacy is only the undisciplined form —
vacuity for the first, unearned agency for the second.
_Avoid_: personify, hypostatize

**Affordance**:
What an object offers a specific agent under a specific environment —
interactability as a property of the object–agent–environment RELATION, never
of the object alone. The record discipline: write "X affords A to P under E,"
never "X is accessible/shared/open."
_Provenance_: borrowed (Gibson 1979, ecological psychology: "The affordances
of the environment are what it offers the animal… It refers to both the
environment and the animal in a way that no existing term does. It implies the
complementarity of the animal and the environment." Objective relational
facts — Gibson's own insistence against "subjective").
_Where we depart_: the ENVIRONMENT is an explicit third relatum — org policy,
platform sandbox, egress proxy — because our failures live there: a Drive
folder with shared=true afforded nothing to Jo under Wewebplus's
internal-only Workspace policy (2026-09-08); hc-ping.com reachable from the
codespace, blocked from the cloud sandbox the same day. Position: the
OBJECT-SIDE DUAL of **Authorizer** — capability computed at the point of use,
never stored, on either side of the relation.
_Realization_: the Drive casualty and its reroutes (`docs/record/
subscriptions.jsonl` 2026-09-08); channel-viability-per-org; every RLS row
(visible-to-whom is the relation's output, computed per query).
_Avoid_: accessible / shared / open as object properties (bits we set, not
the relation's output); perceived affordance (Norman's — what an agent can
SEE it affords; a UI concern, not this entry).

**Identity**:
The what-it-is of a principal — completing **Authorizer**'s declared
what-it-is / what-it-can-do split, whose second half was minted first. An
identity exists only through BINDINGS — **declaration** (asserted socially:
a seat claim, a casting row), **authentication** (exercised cryptographically:
a login, a signed initData), **attribution** (what a record writes:
`decided_by`, a commit author) — each at its own trust grade and layer, and a
claim about "who" is incomplete without naming which binding carries it.
_Provenance_: borrowed (identity and access management tradition; the
binding/trust-grade framing follows its credential vocabulary).
_Where we depart_: **declaration is a first-class binding by design**, not a
defect awaiting elimination — "declared, never authenticated" (seat-casting)
is a stated trust grade, honest as long as it is named. The multi-user climb,
precisely: promote declared identity one rung down the stack so the name the
DATABASE writes is the name the conversation already knows — today five real
humans act through one authenticated principal, so attribution records one
UUID regardless of who acted (the layers do not join; linking them is
post-hoc correlation, not attribution).
_Realization_: the Layer-4 flows — signup → `auth.users` (authentication);
seat claim → `docs/record/seat-identity.jsonl` hash chain (declaration,
tamper-evident); act → `auth.uid()`/`decided_by`/commit author (attribution,
single-principal today); Telegram `chat_id` bindings (`authenticated:telegram`
— a RENTED binding, see **Capability rent**); the `trust` field every event
in `docs/record/events.jsonl` carries.
_Avoid_: user (names an authenticated account only), account (one binding,
not the identity), "the same person" without naming the binding — and NOT the
equivalence sense of the word ("A is identical to B"), which stays avoided
per **Seatworthiness**; this entry is who-a-principal-is, never
sameness-proven.

**Capability rent**:
Acquiring a capability by riding an ecosystem that already possesses it,
paying in dependence rather than construction — every capability has a
friction price per ecosystem, and the implementation decision is a price
comparison, not a build plan. Two disciplines make rent safe: OWN THE MAPPING
(the join between the landlord's identifiers and ours lives in our store, so
the landlord is swappable), and LABEL THE TRUST GRADE (a rented binding is
`authenticated:telegram`, never bare "authenticated").
_Provenance_: borrowed (Coase 1937 — the make-or-buy boundary priced by
transaction cost; the rent metaphor coined here for its honest connotations:
rented capability can be repriced or evicted).
_Where we depart_: the market is platform ecosystems and payment is
dependence — the failure mode is per-LANDLORD (API change, policy, ban),
which stacks on the per-ORG failures **Affordance** names. Relation to
**Capability** (the business entry): that names WHAT must be done; rent
prices WHERE its implementation lives. Relation to the maturity ladder's
floor-raising: rent is inheriting an external landlord's paved floor — class
evidence someone else collected, which is exactly why the trust label is owed.
_Realization_: Telegram-first (chat_id binding + file intake riding personal
phones past org Workspace policy — proven by Jo's channel-live, 2026-09-08);
LINE/LIFF as the swappable landlord for the same primitives; healthchecks.io
as the rented dead-man switch.
_Realization (as a SEARCH, amended 2026-09-13)_: used as a MOVE and not only
as an economics — **capability first, landlord second, price third**. The
search starts from the capability actually needed and asks who already owns
it, rather than starting from a tool and asking what it is good for. Its
tradition already carries the verb: make-or-buy is a decision procedure, not
a category. Instances: the NotebookLM ecosystem pull, where starting from
"ingest heterogeneous sources → make answerable" found that the only real gap
was the SOURCE ADAPTER layer and everything else overlapped Karant's own
heart; the agent-identity pull, where starting from "the agent's own keys"
found Keycard occupying a box an earlier map had drawn EMPTY, and SPIFFE/SPIRE
as the unrented form of the same capability; and #155, where starting from
"structure that makes retrieval complete" disqualified Microsoft GraphRAG on
our own answer contract before any benchmark was consulted — its community
summaries are exactly the artifact 0061 makes un-citable.
_Avoid_: free (rent is paid in dependence), integration (plumbing, not
economics), buy-vs-build (rent is the third thing — revocable, repriceable).

**Body**:
The instantiation an agent runs AS — a machine, a process, an envelope with
credentials and egress — kept distinct from the ROLE it plays (organization)
and from the **Knowledge base** and engine it holds (the mind). One agent may
occupy many bodies over time and must be the same agent; so **identity is never
constitutive of the body**, because if it were, moving would be dying.
_Provenance_: coined. The ordinary English word, narrowed: a body is what a
mind is instantiated in, and the word was chosen over "machine", "host" and
"instance" because those name only the substrate and lose the relation.
_Where we depart_: nothing here is embodiment in the cognitive-science sense —
no claim is made that the body shapes the reasoning. It is bookkeeping about
WHERE an act happened and WITH WHAT, and the whole reason to track it is that
the same claimed act, run on two bodies, can differ without either reporting an
error (**Transposition**).
_Realization_: `record_events.body` (the body a writer CLAIMS) beside
`landed_by` (what the store stamped) · `record_bodies`, which maps a body to a
clearance and fails closed at 0 for an unknown one · a harness session and its
`CLAUDE_CODE_SESSION_ID` · a container, once one exists — at which point the
image digest makes `body` ATTESTED rather than declared.
_Collision_: not **Seat**. A seat is a CASTING — which person a session is
driven by, declared and social. A body is a substrate. Anak's seat has occupied
several bodies; a body can be recast without moving.
_Avoid_: machine (names hardware, loses the mind/role relation), instance,
host, "the agent" when the substrate is what is meant

**Reach**:
What is within a body's grasp — the sources it may consult and the acts it may
perform — **declared in advance rather than discovered by trying**. The
declaration is what makes a finding possible: absence WITHIN a declared reach
is a fact about the world; absence outside it is out of scope; and "I looked
where I expected it" is neither.
_Provenance_: coined. Chosen over "scope" (which says how much, not how far)
and "permission" (which is the grant, where reach is the envelope the grant
produces).
_Where we depart_: the usual instinct is to discover reach by attempting and
seeing what fails. That is exactly what cannot be trusted here — a
mis-resolved absolute RESOLVES, so trying produces a well-formed answer and no
error (**Transposition**). Reach must therefore be written before the attempt,
not inferred after it.
_Realization_: `scripts/precheck.mjs` — the reach of four claim shapes, as
commands (2026-09-13, seeded from four wrong assertions in one session) ·
`check_coverage`, which runs BEFORE retrieval for exactly this reason and is
the product's own instance of the same discipline · `record_withheld()`, which
keeps a filtered read honest about what its reach did not return · a seat's key
set, which is reach expressed as credentials.
_Collision_: not **Affordance**. Affordance is the OBJECTIVE relation — what an
object offers a given agent under a given environment, true whether or not
anyone wrote it down. Reach is the DECLARED envelope a body works within.
Affordance can exceed reach (the body could, but may not) and reach can exceed
affordance (declared, but the environment refuses) — and the second case is a
finding, not a failure.
_Note_: **a reach declaration is falsifiable by a miss.** If an answer turns
out to have depended on a source outside the declared reach, the declaration
was wrong, and that is detectable after the fact from the record. Declare →
run → record misses → tighten. It is the rare thing here with a real error
signal.
_Avoid_: scope, access, permission, "context window" (a different limit
entirely)

**Working set**:
The bounded set of context a body must hold RIGHT NOW to make progress. Exceed
the bound and the body **thrashes** — re-fetching what it just had, never
advancing.
_Provenance_: borrowed (Denning 1968, virtual memory: the set of pages a
process needs during a time interval to avoid thrashing).
_Where we depart_: Denning's working set is INFERRED from recent reference
behaviour and managed by the OS; ours is half declarable — **Reach** bounds the
sources, and which of them matter now stays judgment. And the READER is a body
too: a decision surface larger than the reader's working set does not convey
less, it conveys differently and wrongly, which is why depth scales with blast
radius rather than with completeness.
_Realization_: the context window · `/before-after`'s depth rule · the
enumerated candidate sets that dissolve the **Vocabulary problem** precisely
because they are small enough to hold (35 Doppler projects · 74 records · 57
skills · 29 rule-bearing files · 15 memory stores) · **Inert knowledge** is its
negative — held, and outside the set.
_Avoid_: context window (one mechanism, not the bound), memory, attention span

**Assignment**:
The join that makes a unit nameable: **this BODY plays this ROLE under this
contract, for this span.** A role is a position (the organization layer); a body
is an instantiation (the substrate); neither alone can be pointed at, measured,
or held to anything — the assignment is what turns them into a thing you can
name, experiment on, and compare.
_Provenance_: borrowed (staffing and RACI practice — an assignment is the act
of putting a named party into a named position for a stated period; the word is
taken with that meaning intact).
_Where we depart_: ours carries a **contract** as well as a role — what the unit
must guarantee, checkable without reading its reasoning — because the party may
be an agent, and an agent's *reasoning* is not inspectable the way a person's
account of it is. So the assignment is the only place authority, substrate and
obligation meet.
_Realization_: **none yet, and that absence is the finding.** `record_bodies`
holds body → clearance; the DSL holds roles and RACI parties; `record_events`
holds what a body did. Nothing joins them, so "which unit did this, under what
obligation" is currently inexpressible — which is precisely the missing word
Anak reported on 2026-09-13 when he said he could not name the intelligent
units he wanted to measure.
_Collision_: not **Seat** (a casting — which person drives a session, declared
and social) and not **Body** (the substrate). A seat may occupy many bodies; a
body may take many assignments.
_Avoid_: assignment in the programming sense (binding a value to a name),
allocation, staffing

**Transposition**:
Moving a working thing into a different setting by changing the ABSOLUTE values
it sits on while preserving every INTERVAL between its parts, so that what it
does is unchanged and only where it sits differs — and a transposition is legal
only along a PATH WHOSE EVERY INTERMEDIATE STATE IS PLAYABLE, never as a jump
between two working endpoints. Its failure mode is what the term is for: a part
written as an absolute rather than as an interval — a literal path, a machine
name, an unrecorded "here" — does not transpose, and because it still RESOLVES
in the new setting it yields a wrong answer that GENERATES NO EVIDENCE
INCIDENTALLY — no error, and nothing in ordinary use, logs or exit codes
differs. It is detectable, but only by a trial somebody deliberately built.
_Provenance_: borrowed (music theory — writing or performing a piece in a key
other than the original: all intervals between pitches preserved, absolute
pitches changed).
_Tradition_ (derivation chain): music theory (transposition; the modulation
path, where each intermediate key is itself playable) -> behaviour-preserving
transformation in refactoring (Opdyke 1992, Fowler 1999 — each step leaves the
program working) -> Anak, 2026-09-12, who supplied the playable-intermediate
requirement as constitutive rather than stylistic.
_Where we depart_: music transposes a FIXED score on which every pitch is
written down, so the mapping is the whole job. We transpose a live body whose
dependencies are largely UNWRITTEN, so our hard part is the CENSUS — knowing
which absolutes exist at all — and a wrong transposition here is inaudible,
because a mis-resolved absolute still resolves. That is why the check is owed
to the DESTINATION rather than to the performer: conformance is run by the
setting against the arriving body, never written from inside it (which is also
what dissolves the stage-0 circularity).
_Realization_: racing-remote reasoning correctly inside a wrong
environment-model (post-mortem 2026-09-08); memory keyed by the literal path
`/workspaces/karant` (`docs/agents/install-f1-car.md` §0 — "any other path = a
fresh empty memory"); `KARANT_EVENT_LOG` overridable while sibling ledgers are
hard-coded; the replaceability invariant on the orchestrator (keep the swap one
adapter wide) — each a pitch someone wrote as absolute.
_Collision_: not **Capability rent**, which changes WHO provides a capability
while transposition changes WHERE the same thing plays; a landlord swap is a
transposition OF the binding layer, which is why rent owes "own the mapping".
Not **Migration trigger**, which is a tripwire on a substrate decision.
_Avoid_: migration (moves data and tolerates a silent middle), port (implies
rewriting), "machine-independent" (names a property a system might have;
transposition names the MOVE that must be performed and checked before the
property can be claimed)

**Standing and occurring**:
The two kinds of thing a store holds, told apart by what a row is ABOUT — a
standing commitment (vocabulary, law, a role, a clearance) or a completed
happening (an event, a message, an act). Which one it is DETERMINES four
properties that otherwise look like independent choices: **write authority**
(gated amendment vs anyone may report) · **change rate** (rare and deliberate
vs continuous) · **read shape** (full-load vs tail-follow by watermark) ·
**lifetime** (current projection vs immutable history). So the design question
is one question, and the four answers follow from it.
_Provenance_: borrowed (BFO's continuant / occurrent distinction, quoted from
BFO-2020 `bfo-core.ttl`): a continuant is *"an entity that persists, endures,
or continues to exist through time while maintaining its identity"*; an
occurrent is *"an entity that unfolds itself in time or it is the start or end
of such an entity or it is a temporal or spatiotemporal region"*.
_Tradition_ (derivation chain): formal ontology's endurantism/perdurantism ->
BFO's three-way split, whose **generically dependent continuant** —
*"an entity that exists in virtue of the fact that there is at least one of
what may be multiple copies which is the content or the pattern that multiple
copies would share"* — is the **Knowledge base** exactly, and is why a body on
another machine can be the SAME mind rather than a similar one -> Anak,
2026-09-12, who noticed the four properties arriving "in chains together"
before either of us had a word for the bundle.
_Where we depart_: BFO classifies ENTITIES; we classify WHAT A STORED ARTIFACT
IS ABOUT. A row persists and keeps its identity, so a row is itself a
continuant EVEN WHEN IT RECORDS AN OCCURRENT — applying BFO's categories
directly to our tables therefore gives the wrong answer while sounding right.
The borrow is at the level of the referent, never the storage.
_Realization_: `ai_settings` + `ai_settings_audit` · `org_members` +
`permission_audit` · `record_bodies` (standing) + `record_events` (occurring)
— three pairs built on instinct before the word existed, which is the instance
evidence a term is supposed to have.
_Note_: the bundle is a claim that can fail. Find an artifact whose four
properties split across the two columns and the term is wrong, not merely
inconvenient.
_Avoid_: static vs dynamic (names change rate only, and change rate is the
symptom rather than the cause), master data (primes MDM's customer/product
reference tables), state vs event (true but too thin to carry the four
entailments)

**Modulation path**:
The ordered sequence of intermediate states a **Transposition** passes through
— each one PLAYABLE, and each with the conditions it stands on written down
BEFORE the step is taken. It is Transposition's legality test given a name to
refer to: a move is legal along a path whose every intermediate plays, and
illegal as a jump between two working endpoints with an unplayable middle.
_Provenance_: borrowed (music theory — a modulation path is the route between
keys, and the route is judged by whether each intermediate key is itself
playable, never only by whether the destination is reached).
_Where we depart_: a player HEARS an unplayable intermediate immediately. Ours
is silent, because a mis-resolved absolute still resolves — so every step's
conditions must be **expressible as a command before the step**, not audible
after it. The working rule that falls out: **if a step's pitch cannot be
written as a check, the step is not ready.**
_Realization_: the multi-machine path — S1 a second body READS (checked by a
number: `record_read` there returns N, `record_withheld` returns M, and the
same call here returns N+M) · S2 it WRITES (seq contiguous across two writers,
`body` ≠ `landed_by`) · S3 it PROVES itself (a deliberately mis-configured
body FAILS) · S4 transpose a real body. Each state names what is true after
it, the absolutes it stands on, and the command that verifies them.
_Avoid_: roadmap (names order, not legality), migration plan (tolerates a
broken middle), phases (says WHEN, never whether the middle plays), milestones

**Knowledge base**:
The vocabulary, law and procedure a body must hold in order to BE this agent
rather than a generic one — the MIND, kept distinct from the RECORD (what
happened) and from the INFERENCE ENGINE (the model that applies it). Two
bodies with divergent records disagree about facts and can repair it; two
bodies with divergent knowledge bases MEAN DIFFERENT THINGS BY THE SAME WORD,
both resolve, and nothing is raised.
_Provenance_: borrowed (knowledge-based / expert systems — the knowledge base
· working memory · inference engine triad).
_Tradition_ (derivation chain): expert systems (Hayes-Roth/Waterman/Lenat
1983, where the engine was always a separate swappable part) -> ACT-R's
declarative vs procedural memory (facts-and-rules vs how-to) -> Anak,
2026-09-12, asking that the mind be stored separately from the happenings.
_Where we depart_: ours is natural-language prose rather than production
rules, so nothing MECHANICALLY applies it — the engine interprets where an
expert system executed. That is precisely why pinning the knowledge base does
not make two bodies one mind (see **Semantic conformance**), and why the
engine must be attested alongside it: the same file read by two different
models is two minds, which the triad always knew and our own writing kept
forgetting.
_Realization_: `CONTEXT.md` (vocabulary) · CLAUDE.md's Non-negotiables (law) ·
`.claude/skills/` (procedure) · `docs/record/lessons.md` (its provenance).
Distributed by git, which is the correct rung while every body can clone;
identified per act by `record_events.ctx_version`.
_Collision_: NOT "constitution" — that word is owned by Constitutional AI and
would prime a reader, model included, to complete the gaps from a different
field. The concept is the same; the canonical word is this one.
_Avoid_: context (names a file and a window), prompt, memory (working memory
is the OTHER leg of the borrowed triad, and conflating them loses the split
that made the borrow worth making)

**Semantic conformance**:
The check that two bodies holding the same **Knowledge base** resolve it THE
SAME WAY — probes with expected resolutions, run BY THE DESTINATION against an
arriving body. It yields evidence of agreement on the probes, never a proof of
shared meaning, and it is the second subject of the arrival check whose first
subject is the environment.
_Provenance_: borrowed (conformance testing — test262, the SQL conformance
suites: a standard is shared only to the extent implementations agree on
probes, which is a weaker and more honest claim than compliance).
_Where we depart_: the subject is MEANING rather than an executable spec, so
there is no oracle outside the probes themselves — and the arriving body may
not author them, because an oracle written inside the origin inherits the
origin's absolutes (**Transposition**). A conformance suite an agent wrote for
itself certifies nothing.
_Not a departure_: that a pass is not soundness. Conformance testing never
claimed soundness either; the limit is inherited, not introduced.
_Realization_: none yet — the arrival check is unbuilt. Instances it would
have caught: racing-remote reasoning inside a wrong environment-model; a body
with the record but no repo resolving `gate` or `binding` from a vocabulary it
does not hold.
_Avoid_: alignment (overloaded here and in the wider field), validation,
compliance (claims more than probes can carry), "semantic compiler" — the word
promises soundness over natural language that nothing can provide

**Two-axes**:
Standing (how far trust has been earned: ad-hoc call → chartered task force →
standing unit → department) and implementation form (workflow → skill → DSL →
charter) are orthogonal axes of the same unit. Promotion talk must name its
axis; a claim naming neither is ambiguous by construction.
_Provenance_: coined
_Realization_: the standing axis is `docs/record/maturity-ladders.md`; clan is
parked outside it by ruling (2026-09-06).

**Corner / straight**:
Two pacing modes under full power: corner spends the effort on precision,
straight spends it on distance covered. A pacing instruction names which; "go
fast" alone is not an instruction.
_Provenance_: borrowed (racing craft)
_Avoid_: careful vs fast (precision is not slowness)

**Frame / viewpoint**:
A frame is the constitutive question an analysis is — singular, upstream, and
when wrong it fails systematically. A viewpoint is one angle within a frame —
plural, additive, may stay quiet, and fails locally.
frame:viewpoint :: corner:straight :: strategic:tactical.
_Provenance_: borrowed (frame semantics / framing theory, loosely)
_Avoid_: lens (used both ways; say which), perspective

**Wind-tunnel kernel**:
Verification validates what its model models, and nothing outside it — every
harness has this ceiling, and an honest report names it. The metacognition
verifier is the response: adversarial checking lifted one level, at framings
rather than instances, grounded in a concrete instance and fired by triggers
rather than run continuously.
_Provenance_: coined (the tunnel metaphor borrowed from aerodynamics practice)
_Realization_: the "known holes" section a battery or suite carries, e.g.
`docs/record/seatworthiness-battery-v1.md`.

**Tool-discovery-rung-condition**:
No unit climbs to the implementation rung without first realizing what its
tools can do — preflight is a **gate** before synthesis, never a parallel
lens. Implementation cannot be acquired without realization of tool
capabilities.
_Provenance_: coined (stated by Anak, 2026-09-06)

**Channel-watch**:
A watched channel is one carrying a standing commitment **paired with a named
catalogue of reasons-to-act** (message arrived; aged unanswered past N; a
commitment comes due; silence past the thread's rhythm). No catalogue → no
watcher, whatever the plumbing does. Scope: our side of every conversation,
never a person. A watcher's output is attention, never an outbound message.
_Provenance_: borrowed (ECA — event-condition-action rules, active-database
tradition: "on event E, if condition C, do action A")
_Where we depart_: the acting arm is gated — A fires only through the per-send
gate when it is outbound.
_Realization_: push (Telegram, seats) and pull (email on a cadence) are
interchangeable transports; each must report its own granularity. Mechanism
bounds what a watcher may claim, never what a watcher is.
_Avoid_: monitoring (implies surveillance of persons), polling (names a
transport, not the commitment)
_Amendment (watch-state rungs, ratified 2026-09-08)_: watch claims sit on a
ladder — unwatched → catalogued (reasons named, no perceiving arm) → watched
(a live arm at stated granularity) → attested (the watching itself proven by
canary or kill-test) — and a claim above its proven rung is the over-claiming-
word failure ("watched" for a catalogued channel is the founding instance).
This is **Finest-truthful-grain** applied to watch claims.

**Seatworthiness**:
Fitness of a seat to be substituted for the reference seat, established by a
conformance battery: a pass means "no test we ran distinguishes them," dated
to the battery version — never identity. The observation set is open and
**grows by casualty**: every recorded death feeds the battery.
_Provenance_: borrowed (seaworthiness — certified fit to leave harbor; the
test-passage notion from Liskov substitutability / conformance suites /
bisimulation)
_Where we depart_: those traditions certify against a closed specification;
ours is open and grows from the lifeline ledger.
_Realization_: `docs/record/seatworthiness-battery-v1.md`.
_Avoid_: sameness, identity, equivalence-proven

**Constrained-vocabulary bot**:
An autonomous responder whose generation is bounded by the client's own
sanctioned word-set — their templates, approved wording — as its constitution:
classify → select → fill → send, no per-message human. It cannot hallucinate
a promise the business never approved. Evolution widens the vocabulary
wholesale (a person approves new templates offline); it never frees
generation retail.
_Provenance_: coined (first instance: Golden Onnut, Nordize/karant#141)
_Avoid_: chatbot (says nothing about the bound), template bot (hides the
autonomy)

**Prototype-oracle-production arc**:
The delivery arc for external systems: a prologue, two acts, and a hinge.
Act 0 (the twin run): we implement and RUN the prototype ourselves first —
our substrate, our clock — so the build→run→works loop closes in-house at
machine speed before any user enters the critical path. Weak form: their
code with mocks at every credentialed edge (fast, free, but mocked edges are
where fragility lives). Strong form: a true end-to-end run on OUR OWN
credentials from the test stable, so the user's first run proves only their
configuration, never the system. Act 0 shrinks the user's run from
verification to confirmation; it never retires it — the tunnel validates
what the tunnel models. Act 1: the simple prototype optimized for
time-to-wow — works right away, fragilities tolerated, earns standing. The hinge: the prototype's capabilities are
CAPTURED in a form that survives re-implementation (line spec, typed
decisions, fixtures, walks) — at which point the prototype becomes the
ORACLE, and preserved capability is the SIGNAL that optimization may begin.
Act 2: optimize toward scalable/portable production, swapping bindings freely,
each swap judged against the oracle, landing on seatworthy substrate.
_Provenance_: coined (Anak, 2026-09-07); ratified same day
_Tradition_: make-it-work/make-it-right/make-it-fast; the strangler-fig
migration; the refactor rule (no shape change without an oracle)
_Where we depart_: the middle step is not "clean it up" but "capture it
testably" — and the capture must be canaried against the prototype itself
before it may judge a rewrite (the wind-tunnel limit: a capability the map
missed is a capability the optimization silently drops)
_Realization_: Andres's speed_to_lead — Act 1 is his running system; the
hinge is docs/record/speed-to-lead-mapping-2026-0907.md
_Avoid_: MVP-then-rewrite (hides the hinge), refactor (code-scale only)

**Legibility**:
A structure is legible when a person can tell where a thing goes without being
told. The load it removes is the sorting a reader would otherwise do; the sign
is short because the contents are coherent, not the other way round.
_Provenance_: borrowed (Kevin Lynch, *The Image of the City*, 1960 —
"legibility", the ease with which a place's parts can be recognised and
organised into a coherent pattern; he coined "wayfinding" in the same book).
Named 2026-09-18 from Anak's example: a person looking for a toilet reads one
sign and the question of where is lifted off them.
_Where we depart_: Lynch designs for someone walking through a space they can
SEE. Our parts are invisible until entered and are entered by routing, so a
wrong sign costs no detour — it routes confidently into somewhere nobody
re-checks. Hence [[Room]]'s occupancy obligation.
_Collision_: **wayfinding** is TAKEN in this repo, at another altitude — the
`/wayfinder` skill charts a route through fog for work too big for one session.
Use *legibility* for the property; never "wayfinding" for it.
_Avoid_: discoverability (whether a thing can be found at all — this is whether
its PLACE is obvious); intuitive

**Near-decomposability**:
The test for where a boundary goes: interaction DENSE within a part and SPARSE
between parts. It converts "how should this be chunked" from taste into a
measurement, and it says when NOT to add a boundary — a wall drawn across a
dense region is paid for in cross-referencing forever.
_Provenance_: borrowed (Herbert Simon, "The Architecture of Complexity", 1962 —
hierarchic systems are near-decomposable: strong intra-component and weak
inter-component interaction).
_Realization_: the semantics [[Room]] (rulings share a glossary and a mode, and
share almost nothing with a client deadline); `docs/agents/storage.md`'s
shelves; and DDD's bounded contexts, which are the same idea under another name
— worth noticing, because it means the slides and the rooms argument were one
argument arriving twice.
_Avoid_: modular (the effect, not the test); separation of concerns (a slogan
with no measurement in it)

**Room**:
A bounded set of decisions sharing a MODE, with a sign short enough to route by
and an occupancy count visible from outside. The mode is the point: ruling on a
mint loads the glossary and its traditions; ruling on a deliverable loads the
client and the deadline. Interleaving them costs a mode change per item, which
is what breaks flow — not the volume.
_Provenance_: coined 2026-09-18, at Anak's "each room has a purpose, and people
who want to do something know where to go". Tradition: architectural
programming (deciding what rooms a building needs and how they relate, before
design).
_Where we depart_: a physical room is seen from outside; ours is not, so
**every room owes an occupancy count to a surface beyond itself** — the pit
wall says how many wait in each. That obligation is the whole content of the
term, and without it a room is just a place work goes quiet.
_Note_: the cut that earns a room is [[Near-decomposability]], and the second
test is batchability — semantic rulings batch (independent, untimed), client
decisions do not.
_Avoid_: channel, topic (transports that may carry a room, and may not);
category (a filing idea with no mode in it)

**Execution-spec**:
A capability — an abstract action-taker, of which MCP tools, CLIs, local
functions and services are all one category — bound to its currently-champion
implementation **plus the trial record that justified the binding**.
Capabilities may overlap for reads; writes route through exactly one binding
per capability.
_Provenance_: borrowed (ports and adapters / hexagonal architecture: the
capability is the port, the implementation the adapter)
_Where we depart_: **the binding carries its evidence** — an execution-spec
without its trial record is a preference, not a spec. The protocol-adoption
map (who speaks MCP, A2A, …) is the extrapolation layer: capability sits above
what protocols have captured, and the gap predicts where a tool jumps next.
_Avoid_: tool choice, stack (both hide the swappability and the evidence)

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

**Completed staff work** (handle: **CSW**):
A report to a decider arrives FINISHED — the substrate explained in the
decider's own terms, the options named and priced, one marked as the
recommendation, and what silence means stated — so that the only act left is
to approve or decline. "I am blocked on X" is the failure the doctrine is
named against: it hands the decider the problem instead of the decision.
_Provenance_: borrowed (the US Army doctrine of completed staff work, from
Archer L. Lerch's 1942 memorandum — the staff officer works a problem to
finished form so the chief need only sign or decline. Stated here from the
doctrine rather than from the text in hand; the verbatim wording is owed).
_Where we depart_: our staff officer is an AGENT, and is often the only party
that can see the substrate at all — so the obligation is heavier than the
original's. The brief must TEACH the ground it stands on, and must name what
it could not verify. And a recommendation is never consent: the marked default
fires only when a person names it, because silence is not consent
(decision-briefs.md, amended 2026-08-31).
_Realization_: `preferences/decision-briefs.md` (one surface; every choice
pickable, the default marked on the choice, silence means nothing happens) ·
`preferences/report-handles.md` (anything answerable carries a speakable
address) · ORC-1, the first blocker written this way — and the run of "blocked
on OPS_LOG_DB_URL" lines before it, which are what the rule is against.
_Avoid_: status update (reports state and asks nothing), escalation (names a
direction, not a standard), "FYI", "just flagging"

**Read-across**:
Applying an established finding to every structurally similar site, rather than
to the site you happened to be standing on. The obligation is a SEARCH with a
stated reach; a reach that could not be taken is reported UNKNOWN, never clean.
_Provenance_: borrowed (regulatory science and safety engineering — read-across
between structurally similar substances; in aviation and nuclear, the mandatory
fleet-wide applicability review after an incident). Named 2026-09-19 at Anak's
question: how does a proven experimental finding get adopted back into what was
already built, instead of being fixed just-in-time wherever someone trips on it.
_Where we depart_: a fleet is ENUMERABLE and our sites are not, so read-across
here cannot be a checklist over a known population — it is a search obligation
whose reach is declared, which makes [[Assumption type 5 · Reach]] its standing
failure mode.
_Realization_: HALF-BUILT and it says so. `npm run facts dirty` already flags
every belief citing a superseded fact — the invalidation half, working, 13 found
on first run. But `scripts/facts.mjs` contains ZERO references to experiments,
so EXP verdicts — the most rigorously established facts we produce — never enter
the graph, cannot be cited, and cannot supersede anything. Two wires missing
from a mechanism that runs.
_Avoid_: rollout (one-directional and scheduled); refactor (code shape)

**Correction · corrective · preventive**:
The three depths of response to a finding, so that "we fixed it" stops being
ambiguous about which happened. **Correction** repairs this instance;
**corrective action** removes the cause so it cannot recur here; **preventive
action** acts where it has not happened yet.
_Provenance_: borrowed (ISO 9001 / the quality-system CAPA vocabulary — which is
also the corpus this product serves, so the words arrive already meaning this to
a Thai government reader).
_Realization_: measured 2026-09-19 — nearly every incident this epoch was a
CORRECTION. The dev-supervisor fix (`c17894b`) was the first corrective action:
it removed the cause rather than restarting the server again. Nothing yet has
been preventive, and naming that is the point of holding three words instead of
one.
_Note_: [[Read-across]] is how a corrective action becomes preventive — the
finding travels to sites that have not failed yet.
_Avoid_: fix (collapses all three); mitigation (a fourth thing — reducing impact
without addressing cause)

**Continuous documentation**:
Deliverable documents derived from an append-only record at read time, rather
than authored at a moment. The document is never the source of truth and can
always be discarded; what is kept is the log it projects from. Marginal cost
per document approaches zero, and staleness becomes impossible — nothing is
stored that could go stale.
_Provenance_: borrowed (continuous delivery), Anak 2026-09-18, reasoning about
the 24 ISO work products the Wewebplus contract names but never gives a form.
_Tradition_: CD — every change to source triggers a build, so the shippable
artifact is always current and never hand-maintained.
_Where we depart_: CD builds an artifact FROM SOURCE and ships it as the
product; here the record is not source, the artifact is a projection of
EVIDENCE, and there is no build to keep green whose failure blocks anything.
_Avoid_: doc generation (implies a one-way build); living document (implies a
stored thing being edited)

**Pinned cut**:
A projection frozen at a position in the record, and reproducible from that
position forever. What a person approved is therefore re-derivable and
diffable against today — stronger provenance than a file somebody wrote. A
Design Freeze is a pinned cut, not a separate ceremony.
_Provenance_: borrowed (bitemporality — already carried by the ops-log's `at`
vs `landed_at`), 2026-09-18.
_Tradition_: bitemporal modelling — a store answers both "what is true" and
"what did we believe at time T", so a past view is reconstructed rather than
overwritten. Kin: point-in-time recovery; a git tag.
_Where we depart_: a bitemporal store reconstructs the DATA as-of a time; a
pinned cut reconstructs a RENDERING, so the projection FUNCTION is part of what
must be pinned — a changed renderer invalidates the cut with the record
untouched. That half has no counterpart in the tradition and is the easiest to
forget.
_Avoid_: snapshot (implies a stored copy — a pinned cut stores only a
position); version

**As-built / as-designed**:
The two halves of a projection that runs past the present: AS-BUILT is folded
from the record and is evidenced; AS-DESIGNED is intent that has not happened.
They must not render identically — a document where the two are
indistinguishable asserts as built what was only planned, which is the answer
contract's worst failure wearing a new costume.
_Provenance_: borrowed (engineering document control — design drawings vs
as-built/record drawings), 2026-09-18.
_Tradition_: construction and plant engineering keep the two document sets
separate for the life of an asset, precisely because the built thing diverges
from the drawn one.
_Where we depart_: construction maintains TWO artifacts; we derive both from
one log, so the distinction is a per-claim MARKER inside a single rendering.
That makes conflating them possible in a way it is not on a drawing board —
which is why the rule has to be written, rather than being enforced by the
filing cabinet.
_Avoid_: current vs future state; plan (none carries the evidenced /
not-evidenced distinction that is the entire point)

## Addressing

How things get short, objectable names in briefs and discussion. The point of
an ID is that "S2·A4 differs" replaces a paragraph of pointing.

**This section is a decoder, not a licence.** Ruled by the sponsor on
2026-08-13 answering #61: declare every family so existing records stay
readable, then **stop minting**. New prose writes the words — "amendment 4",
"slice 2", "the third finding" — and a family not listed here is not to be
invented. The list below is a re-run census, 2026-08-31, not #61's: families
that died in between are recorded as **retired** rather than dropped, because
the records that used them are still on disk and still have to decode.

**A page-scoped ID never enters a durable record** — an issue body, a ledger
row, a committed doc, a skill file. There it is unresolvable by construction,
because the next brief reuses the number. (Landed from #61. The live instance
it names: `E2` in `.claude/skills/before-after/SKILL.md` is offered as "the
instance" and resolves to nothing in this repo.)

**Stable IDs** (fixed for a whole build; safe in a durable record):
`#N` — a tracker issue, the only IDs Nordize shares without context. ·
`ADR-000N` — a decision record in `docs/adr/`. ·
`G*n*` and `G*n*.*m*` — a goal and its version, `G1` · `G1.1` · `G2` (see
Goal, Version). ·
`A*n*` — an amendment to the label standard, A1–A4 in
`docs/agents/issue-labels.md`; written "amendment A4" in prose, never bare. ·
`HANDLE` and `HANDLE-*n*` — a report handle and one item on that report:
`FT-1` · `MB` · `WG`. Minted per `preferences/report-handles.md`, registered
in `docs/record/report-handles.md`, never reused. **This is the one family
still open for minting**, and it is the exception because it is registered at
the moment it is coined — global uniqueness is checkable rather than hoped
for, which is the property every family below lacked. ·
`d*n*` — one delta in a delta set, scoped to its folder under
`docs/record/deltas/<set>/` (`d1-runtime`). ·
`S*n*` — a slice, and `S*n*·A*m*` — acceptance criterion *m* of slice *n*.
Collides with the sprints; see below.

**Page-scoped IDs** (meaningful only on the brief that defines them, freely
reused by the next one — and therefore never written into anything durable):
`Q*n*` — a grill-round question (`/grilling`, `/quizz`).

**Stop *n* / gate *n***:
Positions in a carving. Stop = any human pause; gate = the acceptance
checkpoint (see The acceptance loop) — numbered together, so a criteria
exchange can be stop 1 without being a gate. Collides with the Factory's
gates; see below.

**Retired** — no longer minted. Listed so the records that used them stay
readable; the ledger meant is `.claude/skills/palad/LEDGER.md`.
`R*n*` — the Work Graph OS requirements R1–R7. The document they indexed is
gone: R1 and R3–R7 appear nowhere, and `R2` now reads as Cloudflare R2 in
every occurrence in `docs/`. ·
`SEAM·*n*` — a numbered standing constraint in a contract. No contract under
`changes/` uses it; bare "seam" is the live word (see Seam). ·
`C*n*` — a checkpoint on an alignment page. Declared, never instanced. ·
`D*n*` — a dump item in a test run. Ledger rows of 2026-08-09 only. ·
`W*n*` — a confirm-screen write batch. One ledger row, 2026-08-12; the five
issue footers that carried W6–W8 were cleaned under #61. ·
`N*n*` — an open item at a gate · `E*n*` — an evolve decision · `I*n*` — an
intake proposal item. Ledger rows only, 2026-08-09 to 2026-08-13. `I*n*` and
`D*n*` were the same role under two letters, which is part of why both go. ·
`G*n*` in the scenario-test sense — a harvested gap. The letter is the goal's
now; a scenario-test finding takes a report handle.

**Collisions to say out loud.** Each names which sense wins the bare code and
what the other sense writes instead.

- **`A`** — three live senses. `A*m*` bare is an acceptance criterion and only
  ever after a slice (`S2·A5`); an amendment is "amendment A4"; a PALAD unit
  is "unit A". The noun is not optional in the second and third.
- **`C`** — a PALAD unit ("unit C") or a carving ("carving C"); write the
  noun, never the bare letter. `C4` in a diagram context is the architecture
  model and not an index at all.
- **`G`** — the goal wins the letter outright. It is the sense that reaches
  the tracker, the lens instruments and this glossary; the scenario-test sense
  is retired above.
- **`gate *n*`** — one live sense and one in the record. Live: the acceptance
  checkpoint in a carving. In the record: gates 1–8 of Factory V1, the
  eight-gate document machine cut on 2026-08-30 — `docs/spec/FACTORY.md`,
  `docs/spec/SPRINTS.md` and `docs/spec/RUNNER.md` still say "gate 3", "gate
  5", "gate 7" in that sense and are dated records that stay as written.
  Outside those three files, "gate *n*" is the carving sense.
- **`S`** — slice versus sprint, and this is the one collision declaration
  does not settle. `S0`–`S10` are the eleven sprints, named in `CLAUDE.md`'s
  first table and throughout `docs/spec/SPRINTS.md`; `S1`–`S4` are the chain
  merge's slices. Both are live, and both are read aloud as "S two".
  **Proposed, awaiting the sponsor's word:** the sprints keep the bare code —
  they are older, wider, and sit next to identifiers, so moving them would
  touch `CLAUDE.md`'s first table and a 4,600-line spec — and a slice is
  written "slice 2", or qualified by its change (`chain-merge S2`) where a
  code is genuinely wanted. `S*n*·A*m*` stays unambiguous either way, because
  a sprint has no `·A` form. Until that word is given, both senses are in use
  and a bare `S2` must be qualified by whoever writes it.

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

**Stop** *(PALAD sense)*:
Any pause that waits on a human. A **gate** is the specific protocol stop
(VERIFIED → ACCEPTED); every gate is a stop, not every stop is a gate.
_Collision_: **Stop** *(V2 sense)* under The factory is a different referent —
a halt in a run, not a pause in an acceptance loop. Both senses were live and
only one was labelled until 2026-08-23.

**Contract**:
The approval surface of a unit: requirements + acceptance criteria +
constraints, with implementation deliberately opaque. Shape defined in
`preferences/decision-briefs.md`.
_Avoid_: spec (that word means the published tracker issue), plan

**Hand-back**:
Returning unbuilt slices to the owner at a pre-agreed boundary, with their
criteria already agreed — the opposite of silently continuing.

## The organization layer

Where Karant's work sits inside a business. Borrowed from business-process and
enterprise-architecture practice, and from the Organizational Pattern Language
Anak designed alongside it. Karant models the workflow tier and below; the two
tiers above are named here so a mapping has somewhere to land, and so a gap in
them is visible rather than nameless.

**Capability**:
Something a company must be able to do to fulfil its mission, stated as *what*
and never *how*.
_Provenance_: borrowed (business capability modelling, enterprise architecture)
_Avoid_: function, competency, area

**Process**:
An end-to-end chain of work that crosses workflows and delivers an outcome —
Lead-to-Cash, Issue-to-Resolution, Source-to-Pay. This is what a *sequence of
workflows* is called.
_Provenance_: borrowed (business process management)
_Avoid_: end-to-end flow, journey, pipeline, sequence of lines

**Operating model**:
How an organization arranges people, process, technology, information and
governance to execute a strategy.
_Provenance_: borrowed (organization design)
_Avoid_: org chart, structure

**Actor**:
Who or what performs work — a person, a team, an agent, deterministic software,
an external system or organization.
_Provenance_: borrowed (BPM; Organizational Pattern Language dimension 3)
_Avoid_: **role** (a role is a named set of permissions in the clearance ladder,
`0003`; an actor is the performer, and the two are independent), owner,
assignee, resource

**Authority**:
Who or what may decide and act. The dimension that distinguishes an agentic
workflow from a human one, which is why neither can be expressed without it.
_Provenance_: borrowed (organization theory; Organizational Pattern Language
dimension 4)
_Avoid_: permission (that is the RLS layer, and it is about access, not
judgement), ownership, autonomy level

**Authority pattern**:
A named, recurring arrangement of decision rights. Five: **Human Gate** (a
person decides, always) · **Threshold Delegation** (the actor decides below a
stated bound) · **Human-on-Exception** (the actor decides; a person takes the
unusual case) · **Policy-Constrained Autonomy** (the actor decides within a
written policy) · **Dual Authorization** (two parties must agree).
The five are not ranked. The order of ADOPTION is: start at Human Gate and move
only on recorded evidence that the person changed nothing — which is why the
pattern has to be a stated value even when it is the obvious one, or "chosen"
and "the only thing expressible" look identical in the record.
_Provenance_: borrowed — management by exception, delegated signing authority,
four-eyes / separation of duties, policy-based authorization
_Realization_: `authority?: AuthorityPattern` on `LineDecision`
(`src/lib/dsl/core.ts`, 2026-08-27 — gap 5 closed at the declaration layer;
absent means "not yet decided", explicit `human_gate` means chosen; the
`authorities()` projection carries only explicit declarations)
_Avoid_: approval level, maturity level — they are locations in a design space,
not rungs on a ladder

**Design space**:
The eight dimensions any arrangement of work is a point in — purpose, work,
actors, authority, information, coordination, control, adaptation. It names
trade-offs; it does not prescribe an answer.
_Provenance_: coined (Anak's Organizational Pattern Language), assembled from
organization and management theory
_Avoid_: framework, model, taxonomy

**Organizational Pattern Language**:
The catalogue of named arrangements — authority patterns and their peers in
work, coordination, control and adaptation — that a design in the DSL may cite.
A catalogue, never a notation: the DSL is what a choice is written in, the
pattern language is what is chosen from.
_Provenance_: borrowed (Alexander's *pattern language*), applied to
organizations
_Avoid_: using it as a name for the DSL itself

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

**Workflow**:
A kind of work a run performs — bug fixing, code review, feature development.
Ten of them.
_Provenance_: borrowed (business process management)
_Avoid_: production line, workflow type, row
_Collision_: this entry itself said *production line* until
2026-08-23, and told readers to avoid the word the code, the schema and the
interface had always used — `workflow_row`, `WORKFLOW_TYPES`, `WORKFLOW_ROWS`,
the `"Workflows"` strings. `"production line"` appears in no source file; the
glossary was the outlier. Swept the same day from `CLAUDE.md` and
`docs/spec/FACTORY.md`. **Four uses remain on purpose**, all inside dated
records the age test says are append-only: `FACTORY.md`'s provenance table and
three entries in `SPRINTS.md`. A record is not repaired; it is left as written.

**Station**:
One of the eleven positions a workflow may walk, from trigger to continue. A
label, never authority.
_Provenance_: coined (the manufacturing metaphor; BPM would say *activity* or
*task*, neither of which carries the fixed-position sense)
_Collision_: the documents say **station**, the code says
**function** — `FUNCTION_IDS`, `runs.current_function`, the
`factoryV2.function.*` message keys. One concept, two words; the column name is
`0001`-era and does not move. Prefer *station* in prose.

**Decision point**:
A named place in a workflow where human judgement belongs, and what kind. Stored as
`<line>.<decision>`; twenty-nine of them, fixed by migration `0060`. A
classification, **not** an enforcement — what makes the judgement binding is
which machine it happens on. A place qualifies when the answer is
**underdetermined by the inputs** — two reasonable answers exist and the choice
changes the output. Where the answer is determinate, an agent answering is
execution, not judgement.
_Provenance_: narrowed — DMN says *decision*; a decision point is the declared
PLACE for one, never the decision itself.
_Avoid_: approval, checkpoint, gateway

**Run**:
One traversal of one workflow for one project.
_Provenance_: coined — BPM would say *process instance*.

**Ask**:
A question raised *by* a run that a person must answer before it continues.
Distinct from a decision point, which names where a question belongs; an ask is
an instance of one being posed.
_Provenance_: coined — the nearest borrowed terms are BPMN's *user task* and the
workflow literature's *work item*, both of which name assigned work rather than
a question raised by the machine.
_Realization (session tier, 2026-08-29)_: the same concept now also runs
between the agent and the sponsor — every agent reply ends with a
structured ask (what is needed · options · a recommendation · what is NOT
needed) or the words "no asks on you", and the Move Board carries the open
asks as a standing strip. The product's asks table and this practice are
one concept at two tiers.

**Gate** *(factory sense)*:
A `run_gates` row — the Factory's authority to advance. The only table in the
schema whose agent cage has no escape clause, so "a gate is opened by a human,
or it is not opened" is enforced by Postgres rather than by an `if`.
_Provenance_: coined. **Not BPMN's *gateway*, which means branching and carries
no authority** — a near-homograph a BPM-literate reader will conflate. Say
*gate* only for authority to advance.
_Collision_: **PALAD also uses gate and stop** (see The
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
workflow. The finish line that lets a DSL be proved before anything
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
