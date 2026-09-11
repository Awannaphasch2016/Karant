# Wewebplus meeting — three Gamma one-shot prompts (2026-09-11)

Room: P'Jo (board director; branding / corporate identity / social; AI-adoption
lead) + P'Tar (manager; pre-sales, delivery, multi-project). Anak walks it live;
Nordize records. Business register — no implementation vocabulary.

Deck 1 CLIENT-SAFE (reusable in front of a CEO) · Deck 2 PARTNER-ONLY (carries
honest limits) · Deck 3 WEWEBPLUS-ONLY (commercial strategy).

Sources: docs/record/scope-thesis-2026-0911.md and gaps e980d3, 96f88b, 8e2585,
99dc62. Claims verified against the repo before writing; nothing here asserts a
capability that is not shipped, and the one architected-not-deployed claim
(data residency) is worded as architecture, never as guarantee.

---

## DECK 1 — "The Shift" · CLIENT-SAFE · 10 cards

Create a 10-card presentation for senior business leaders (a board director and
a delivery manager at a Thai systems-integration firm) whose job after reading
it is to place our work on the AI map and judge whether the position is
defensible. They are business readers: no code, no implementation vocabulary.

Format: 10 cards · detailed text density (the cards must carry the full
argument without a speaker) · confident, plain, evidence-led tone — not
promotional · English with the occasional Thai keyword in parentheses where it
aids recall · diagrams and abstract shapes only, no stock photos of people, no
logos.

Rules: every coined term is defined on the card where it first appears. No
invented statistics, customer names, or market-size figures. Never state a
capability as guaranteed when it is architected — use "architected so that".
Do not use the words "revolutionary", "cutting-edge", or "game-changing".

Card 1 — Most AI projects buy tools. The value is one layer below.
Companies adopt chat assistants and agent tools, then find the work has not
changed shape. Set up the central question: if the tools keep changing every
six months, what is worth building on?

Card 2 — The old frame: AI bolted onto a workflow
One assistant, one person, one task at a time. Productivity rises for the
individual and the organization's way of working stays exactly as it was.
This is where most enterprise AI stops.

Card 3 — What actually changed: many agents, and people, on one substrate
The unit is no longer a person using an assistant. It is a set of agents and
people working on the same shared record of what happened, who decided what,
and what is owed next. Note that everyone serious is converging here.

Card 4 — The crowded layer: interfaces
Chat apps, agent consoles, IDE copilots. This layer is well funded, fast
moving, and replaceable — the interface you standardise on this year is not the
one you will use in two.

Card 5 — Where we sit: beneath the interface
What we own is the brain, not the screen: a semantic space (the shared
vocabulary and rules an organization's agents reason with) plus workflows that
run in the cloud. Interfaces sit on top and can be swapped without rebuilding
the thing underneath.

Card 6 — Consequence: you do not re-buy when the tool changes
Because the interface is a replaceable piece, an organization that invests here
keeps the investment across tool generations. Today the surface can be
Telegram; tomorrow it can be something else; the work underneath is unchanged.

Card 7 — Reachable by any agent, not a platform to migrate onto
The capabilities are exposed over an open protocol (MCP), so an agent or app
connects to obtain one — no migration, no replacing the stack a company already
runs. Connect, do not convert.

Card 8 — What a capability is, precisely
A capability is something an organization must be able to do to fulfil its
mission — stated as WHAT, never HOW. "Answer a question from our own documents
with the page it came from" is a capability. Supabase, a model vendor, a
particular tool: those are replaceable implementations of it.

Card 9 — Privacy is a boundary in the database, not a promise on a screen
The separation between one organization's data and another's is enforced at the
storage layer by row-level security, so an application bug cannot leak across
it. State plainly: architected so the data boundary is enforceable; the
deployment shape that keeps everything inside a client's own perimeter is a
decision made per engagement.

Card 10 — Where this goes: agents as members of the organization
Not "staff use AI tools" but agents with defined capabilities, owned by named
people, acting on their behalf, with every action on the record. Tools →
workflows → members. Close on that arc.

---

## DECK 2 — "What Exists" · PARTNER-ONLY · 11 cards

Create an 11-card presentation for two close partners who will see a live
demonstration alongside it. Its job is to show what is already running — not a
roadmap — and to be honest about what is not solved. Audience is business-level;
avoid implementation detail except where it is the evidence.

Format: 11 cards · detailed text density · plain, factual, understated tone —
this deck persuades by being checkable, not by being exciting · English ·
diagrams, screenshots-as-placeholders and simple system sketches; no stock
photography.

Rules: every claim on these cards is something that exists today; anything
unfinished is on the "not solved" cards and is stated without softening. No
invented numbers. Do not describe planned work in the present tense.

Card 1 — This is what runs today
Frame the deck: not a roadmap, not a demo built for this meeting. A working
system in daily use, with its gaps named on purpose.

Card 2 — Seats: real people, each with their own working session
Several people across three organizations drive their own sessions of the same
harness, in their own language, on their own work. Each seat carries its own
context and its own history.

Card 3 — The line: eleven stations, and gates only a person can open
Work moves through a defined sequence from request to handover. The decision
points are enforced in the database itself, not in the interface — an agent
cannot open them, by construction rather than by policy.

Card 4 — The record: append-only ledgers
Gaps, events, decisions, trials, complaints — each written once, never edited.
The system's memory is a record, not a recollection, and anybody can read back
what was decided and when.

Card 5 — What it refuses to say
Generated work carries a banner stating exactly what was and was not done: not
run, not tested, not reviewed. Where a build actually ran, the banner changes to
say so and still claims no outcome. The refusal is the product.

Card 6 — On the phone: decisions routed to a chat app
Human judgement arrives where the person already is. A member of this room is
already connected to it and used it this week.

Card 7 — LIVE — walked here
Placeholder card for the live demonstration. One line only: the presenter shows
the working system rather than describing it.

Card 8 — How fast this moved, and why that matters
State without numbers: the work above was built and put in front of real users
in weeks, by a very small team, because each capability paves the road for the
next. Velocity here is a property of the method, not of heroics.

Card 9 — Not solved: identity at fleet scale
Multiple people work through one set of credentials today, so the system knows
who drove but cannot cryptographically prove it. The fix is known; it is not
built.

Card 10 — Not solved: the design-system gap
Our shared vocabulary does not yet align with the component and schema semantics
of user interfaces, which makes generated UI work harder than it should be. A
real design system is the missing half. Say plainly that this is an invitation
to whoever owns design systems in the room.

Card 11 — Why we show you the gaps
Because a partner who only sees the finished surface cannot help, and because a
system that hides its limits cannot be trusted with a bank's documents. Close on
the standard: nothing here claims more than it can show.

---

## DECK 3 — "The Path" · WEWEBPLUS-ONLY · 10 cards

Create a 10-card presentation for the leadership of a Thai systems-integration
company deciding how to commercialise a technology partnership. Their job after
reading it is to choose what to sell first. Business register throughout.

Format: 10 cards · detailed text density · direct, commercial, unhyped tone ·
English with Thai keywords where they aid recall · simple diagrams, sequence
and funnel shapes; no stock photos, no logos, no invented client names.

Rules: this is a sequence, not a menu — each stage must read as following from
the previous one. No invented revenue figures, market sizes or case studies.
Any capability described as protecting data is stated as architecture, never as
a guarantee. Do not promise exhaustive automated search; the claim is bounded
experiment with a declared pass criterion.

Card 1 — The question this answers: what do we sell first?
Frame: the technology is real and the market is noisy. The decision is
sequencing, not enthusiasm.

Card 2 — Category choice: sell the transformation, not the tool
As a product we would be compared feature-by-feature with companies a thousand
times our size — an unwinnable comparison. As a transformation consultancy we
are compared with other consultancies, none of which owns a capability
multiplier. Choose the category where the asset is an unfair advantage.

Card 3 — Stage one: AI-native transformation, function by function
Development, finance, accounting, operations. The engagement is not "install a
tool" but "change how this function works, with agents in the loop", delivered
by people who have already done it on themselves.

Card 4 — The wedge that opens the conversation: data stays in the house
Thai enterprises, banks and government must solve data confidentiality
regardless. An offer where the boundary is enforced in the storage layer beats
a chat product plus integration work, because the client was going to pay for
that boundary anyway.

Card 5 — Corpus planning: get the language right and every agent gets smarter
Define an organization's working vocabulary — its terms, its rules, what each
word means in that company — and every agent operating inside it improves at
once. This is a service nobody in this market is selling, and it needs no new
software to deliver.

Card 6 — Stage two: every engagement leaves reusable assets
Five tasks do not need five workflows; one workflow absorbs them. What is built
for the first client becomes the starting point for the second. Margin improves
with each engagement instead of resetting.

Card 7 — Sell one capability, not a platform
No big-bang installation. A client obtains a single capability over an open
protocol, alongside whatever stack they already run. The platform arrives as an
implication, never as a demand.

Card 8 — The method itself is sellable: a tool is not a capability
When two tools both claim a capability, nobody knows which is better for this
client. We do not guess: we define the field, run a bounded experiment with a
stated pass criterion, and pick the winner on evidence. That selection method is
a deliverable in its own right.

Card 9 — Stage three: the product is the residue of consulting
Each engagement deposits reusable workflows. When the deposit is thick enough,
the product exists without a separate build — and it was paid for along the way.

Card 10 — What we need from you
Delivery capacity and design-system expertise. State it plainly: the accelerant
exists; the constraint is people who can deliver transformations and someone who
can close the design-system gap. That is the partnership, and it is what neither
side can do alone.
