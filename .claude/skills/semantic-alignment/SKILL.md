---
name: semantic-alignment
description: Keep concepts, words, and usage in agreement — the glossary in CONTEXT.md and the prose that uses it. Use when a term is being defined, renamed, or challenged, when prose contradicts the glossary, when a borrowed word needs its tradition and departure stated, or when any work is about to introduce vocabulary the glossary does not hold. (Alignment of vocabulary — not the AI-safety sense.)
---

# Semantic alignment

*(Renamed from `semantic-refactor`, 2026-08-28: the charter outgrew the name —
"refactor" names ONE move this skill makes, the repair pass when alignment has
drifted; the purpose is keeping three things in agreement: the concepts, the
words, and the usage. The rename is the lab→dials shape. Records citing the
old name are history and stay.)*

Alignment, applied to vocabulary: concepts, words, and usage kept in
agreement. It carries more weight than code work because there is **no
compiler between the words and the behaviour** — `CONTEXT.md` is loaded every
session, so renaming a concept is closer to editing the program than to
tidying it. A semantic *refactor* — form changes, meaning holds — is this
skill's repair move, not its definition.

**There is no oracle.** Nothing proves a renamed concept still means what it
meant. Two things stand in for the test suite, and both are stations below:
*verify* cross-checks the code, and *continue* records the diff.

The rules are in `CONTEXT.md`'s header — the four marker classes, borrow-or-coin,
altitude, constitutive-vs-current. **Read them each run.** They are edited by
this skill's own runs, so memory goes stale. `docs/adr/0007-borrowed-vocabulary.md`
holds why they exist and the dated instance counts. The age test and the shelves
are `docs/agents/storage.md` §1–2, reached through `/shelve`.

Those rules reason **word by word**. The layer above them — the analogical
domains a word arrives from and drags structure in behind — is
`docs/record/analogy-register.md`: which domains are live, what each supplies,
and the **feasibility test** that says when one has stopped fitting. Station 4
reads it, station 5 obeys its pre-identifier trigger, station 9 updates it. An
analogy propagates into schema, not just prose, so a domain caught late cannot
be unwound cheaply — the register exists to catch one early.

## The line this skill is, before it is one

Like `/shelve`, this is the reference implementation of a Karant line that does
not exist yet. Its stations are named so promotion to the DSL is a
transcription. Walk them in order; skip none; say which you are at.

## The planner — always run this first

One door (CONTEXT.md: the skill-front-door altitude): a bare invocation
carries a situation, not a mode — the human's transport. An explicit mode is
the agent's transport; it skips detection but still prints. Detect before
walking:

- a concept described the long way, no word for it → **define**
- "wrong word is canonical", a name that grates → **rename**
- prose or a person's usage contradicts an entry, or an entry contradicts
  observed behavior → **reconcile**
- a smell with no term in hand ("read this section for drift") → **audit**
- "where's the boundary between X and Y" → **stress**

**Close over the rules**: reconcile before define when both fire on the same
ground (settle what the old entry means before the new one lands beside it);
rename appends its sweep; modes on the SAME term chain in sequence — the
stations share one perceive. Independent terms are separate plans, run one
after another, never interleaved: parallel walks on adjacent glossary ground
race the same file, and vocabulary modes are almost never truly independent.

**Print the plan as one line before station 1** — e.g. `plan:
reconcile(Concord scope) → define(visual algebra) → shared stations 6–9`.
Station 8 stays ONE gate for the whole plan: every entry the plan produced,
shown together. **Log the plan's reception**: a veto or corrected mode at
the gate is a misroute — a failure case for improving the detection triggers
above. Bare usage is the designed path, not a defect; the misroute is the
signal.

Done when: the printed plan names every mode that will run, in order, before
any station has walked.

## Modes

- **define** — a concept has no term (absorbs term CAPTURE from the retired
  `/domain-modeling`: entries land in the house shape — definition, then
  `_Provenance_` with borrow-or-coin stated, then `_Avoid_`)
- **rename** — a term exists and the wrong word is canonical
- **reconcile** — prose and the glossary disagree (absorbs CHALLENGE: when a
  person uses a term against its glossary sense, say so at the moment of use —
  "the glossary defines X as …; you seem to mean Y — which is it?")
- **audit** — a section is read for drift with no term in hand; also the mode a
  **domain review** runs as, when station 4's feasibility test fires — the
  subject is then a domain in `analogy-register.md`, not a term in the glossary
- **stress** — absorbed from `/domain-modeling`: invent concrete scenarios
  that probe a fuzzy boundary between two concepts and force precision;
  outputs either a sharpened entry or a recorded ambiguity the sponsor rules on
- Any mode may end with the **ADR three-part test** (also absorbed): offer an
  ADR only when the decision is hard to reverse AND surprising without context
  AND the result of a real trade-off; all three or no ADR — the ADR itself is a
  record and goes to `docs/adr/`, never into this skill or the glossary

Every mode walks every station. `rename` is the only one that reaches the sweep.

## The stations

**1 · trigger** — say which mode, and what raised it. A term argued about in
conversation counts; so does a word in a diff.

**2 · perceive** — gather the raw three, and quote rather than summarise: the
passage as written, the glossary entry as written, and **what the code actually
does**. Grep the schema, the constants and the message keys for the word before
forming any opinion. The glossary has been the outlier before.

**3 · interpret** — name the concept in one sentence that mentions no word for
it. Then find every existing term that could already be it. A concept that maps
onto an entry already present is a `_Collision_`, not a new term.

**4 · evaluate** — **extend, then borrow, then coin, in that order.** Extending
is cheapest and arrives pre-structured; coining is last.
- **Extend first.** Read `docs/record/analogy-register.md` — the fifteen
  analogical domains this repo is already live in, what each supplies, and how
  far each has been extended. Ask whether one of them already reasons about
  this concept. Extending a domain along its own axis is nearly free
  (`CONTEXT.md`'s *the two registers* is the standing rule); a concept a live
  domain already implies needs no new source field at all.
- **Then borrow**, if no live domain reaches it. Search the source fields —
  organization and management theory, BPM, enterprise architecture, decision
  management, linguistics, psychology. Borrowing means **quoting the source's
  own definition**. A borrow you cannot quote is a coinage wearing a borrowed
  name.
- **Then coin**, last, and only after naming which domains were searched and
  what each refused to supply. That note is not decoration: three coinages
  inside one domain's own subject matter is a feasibility signal against the
  domain, and the signal is unreadable if the rejections were never written
  down.
- Either way, decide superset or sibling. A superset takes the whole lexicon; a
  sibling takes the word and owes `_Tradition_` plus `_Where we depart_`.
- **Then run the register's feasibility test on the domain you extended or
  borrowed from** — `docs/record/analogy-register.md` §4. It is falsifiable and
  it is not restated here. Two signals on one domain, or any signal on a domain
  whose words have reached an identifier, makes this run a **domain review**
  rather than a term entry: the subject at station 8 becomes the domain.
- **Then permute** (the sponsor's rule, 2026-09-01). Walk the candidate
  through the repo's REAL contexts — enumerate the sentences our work would
  actually make it say ("the car is empty", "an agent rides the car", "the
  car's authority") and find where the narrative breaks; the break is the
  finding, exactly as the DSL's first independence rule was killed by its own
  dogfood refusing it. **Creator ≠ verifier**: the permutation walk is run by
  a party independent of whoever proposed the word — self-assessment is the
  named anti-pattern, and this is `independentOf` applied to vocabulary. The
  permutation record travels to station 8 with the entry, so the gate spends
  judgment on survivors rather than patience on candidates.

**5 · decide** — placement and markers.
- Constitutive structure goes in the body; merely-current structure goes under
  `_Realization_`. The test is the age test on the definition: *what would make
  this untrue?*
- Write a marker only where the argument that produced it actually happened.
  Every marker is optional, permanently.
- `_Not a departure_` is for components absent without meaning anything.
- **The pre-identifier trigger.** If this term's word is headed for an
  identifier — a column, a CHECK value, a table, a route segment, a message-key
  prefix — its domain must already carry a `_Tradition_` line. One sentence of
  prose before one line of DDL, because an analogy in a CHECK constraint does
  not unwind without a migration and every file that reads the column. Two
  domains are already past that point; `analogy-register.md` §0 names both.

**6 · execute** — write the entry. Definition first, two sentences at most,
saying what it IS. Markers after.

**7 · verify** — three checks, each named out loud with its result:
- **code** — the entry agrees with the schema, the constants and the strings, or
  the disagreement is stated in the entry
- **altitude** — every departure sits at the level of the tradition named. A
  missing component is not a departure from a way of thinking. A fault here is
  also the *altitude fault* signal against the whole domain, so record it in
  `analogy-register.md` and not only in the entry
- **spread** — the new word appears in no other entry's `_Avoid_` list, and its
  own `_Avoid_` names the words it displaces
- **claim** — the name claims no more than the thing has PROVEN: test each
  word of the term against the thing's evidenced rungs ("standing-LIVE" for a
  manually-republished page and "watched" for a catalogued channel are the
  canary instances — both fell within 24h of naming). An over-claiming name
  fails verify even when the definition beneath it is honest, because readers
  inherit the word, not the definition. Ratified by Anak 2026-09-08.

**8 · confirm** — a shared language changes by agreement. Show the entry and
the three verify results, and let a person accept it. This station is a **Human
Gate**; do not answer it yourself.

**The person is Anak, sole and non-delegable (ruled 2026-09-05).** Adding,
changing, updating or removing anything in Karant's semantic space is Anak's
sign-off alone — not a seat's, not another user's, not the agent's. This was
implicit while Anak worked solo; the multi-seat world makes it load-bearing,
because the harness is an externalization of *his* way of thinking and the
glossary is its spine. Without this gate, a user's framework (e.g. Bogdan's
clarity gate) would leak into the canonical vocabulary unchecked, and Karant
would stop being one coherent mind and become an unowned blend. A seat or user
may **propose** a term and the agent may **map** another person's thinking into
Karant's words (a reading, held as a candidate — a gap capture, never a glossary
write); only Anak **ratifies** an entry into `CONTEXT.md`. Same shape as
Agenthood's "one sovereign" and the amanuensis rule (exercise, never originate).
Anak's working name for the harness-as-externalized-cognition this protects:
*cognitive harness* — a candidate, itself awaiting this gate.

**9 · continue** — three questions.
- Did this run extend a domain, add one, or move a count? Then update
  `docs/record/analogy-register.md` — its counts are a dated reading and go
  stale silently. Re-measure with the commands in its §1 rather than
  incrementing by hand.
- Did a canonical word change? Then sweep **rule-shaped prose only**. Records
  are dated and stay exactly as written; say in the entry which you left and
  why. A record is not repaired.
- Is the decision hard to reverse, surprising without context, and the result of
  a real trade-off? Then it earns a line in `docs/adr/0007-borrowed-vocabulary.md`.

## What earns a term

A concept earns a term when it has **instances** — places in this repo where the
thing already happens and is currently described the long way. Name the
instances in the entry. A term with none describes a state nothing is in, and
should say so where it stands.

## When this walk is owed — the load-bearing threshold (ruled 2026-09-01)

One-off prose stays free: a word that lives and dies in one sentence needs no
ceremony, or the gate becomes a queue and gets routed around — which is how
interlocks die. The walk fires when a word is about to become **load-bearing**:
entering a ledger, a report title or handle, an issue title, a skill, a schema
identifier, or visibly recurring across artifacts. Reuse is the tripwire, not
utterance.

**Push-at-surprise comes FIRST (the sponsor's rule, 2026-09-02).** A cadence
detector catches drift after the fact; an INSIGHT is hottest at the moment it
surprises. When a new concept crystallises mid-conversation — the sponsor's
or the agent's — the agent PUSHES the proposal right there: the candidate
word, a one-line definition, and the borrow-or-coin guess, surfaced in the
reply so the human can capture or correct while it is hot, not discover it
cold in a queue. The cadence sweep (vocab-drift.mjs) remains as the net under
the push — it exists for what the push misses, because:

The threshold cannot rely on the coiner noticing: four coinages went un-gated
on 2026-09-01 alone ("north-star", "second body", "rung-claim violation",
"decision-surface *protocol*") — a live instance of *an agent can know a rule
and still not invoke the tool that enforces it*. So detection is mechanized:
`node scripts/vocab-drift.mjs` sweeps recent ledgers and report bodies for
candidate coinage absent from `CONTEXT.md` and the analogy register, on a
cadence. It is a wording heuristic and says so (the lane.mjs pattern — a
filter so the population cannot be claimed empty from memory, never a
verdict); its queue drains through this skill's normal walk, and only
station-8 survivors reach the sponsor.

## What this skill does not do

It does not fill the marker grid. The departures in `CONTEXT.md` are counted as
evidence of where Karant does work of its own, so a departure written to
complete a row corrupts a reading the file takes of itself. Write markers when
an argument produces them.

It does not rename identifiers. Columns, constants and message keys move only
through a migration with a reason of its own; `runs.current_function` is the
standing example. Prose and message strings are this skill's whole surface.
