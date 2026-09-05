# Coordination patterns for standing mixed human–agent units — 2026-09-01

> ⚠ AI draft · not run · not tested · not reviewed
> Karant reads documents and proposes approaches. It cannot execute code.

A catalog for the sponsor's gate: coordination patterns with checks and
balances, borrowed from management and organization theory, for standing
multi-agent units — his candidate words are "department" and "clan", and
**every naming decision in this file (department vs clan vs other, and every
role name) is the sponsor's to make, not this document's**. This file only
supplies the material his gate rules on.

The method is the house rule from
`.claude/skills/semantic-alignment/SKILL.md` station 4: *borrowing means
quoting the source's own definition — a borrow you cannot quote is a coinage
wearing a borrowed name*. So each pattern below carries (1) the source
tradition named at citation grade, (2) the check-and-balance it encodes,
(3) **the constraint check** — what the tradition assumed about human members
and which assumptions break or invert with agent members, and (4) the adapted
form for a unit whose native members are humans AND agents. This is the same
discipline `src/lib/dsl/core.ts` already applied to RACI ("borrowed rather
than invented … taken with its own definitions rather than re-cut") and that
`docs/record/analogy-register.md` §4 exists to enforce: the BPM & organization
theory domain already fires the *unexamined mass* signal, so a batch borrow
from that field without constraint checks would be exactly the failure the
register documents.

The standing constraint differences, used throughout, stated once:

| humans (what the traditions assumed) | agents (what actually holds) |
|---|---|
| career incentives, reputation, shame | none — no pattern may rely on an agent *wanting* to look good |
| fatigue, limited attention | infinite patience, cheap parallelism |
| independent errors across people | **correlated errors when same-model** — N copies is 1 lens |
| tacit skill accumulates across years | nothing accumulates across sessions unless the harness stores it |
| slow communication, meetings costly | messages nearly free — coordination cost inverts |
| information asymmetry between ranks | perfect recall of written instructions, but **unreliable invocation** — an agent can know a rule and still not invoke the tool that enforces it (SKILL.md's own worked instance, 2026-09-01) |
| trust built over years | trust is a property of the *cage*, not the member — `run_gates`' RESTRICTIVE `not is_agent()` (0047) |

---

## 1 · Hierarchical approval — the chain of command

**Source tradition.** Classical administrative theory. Fayol's *Administration
industrielle et générale* (1916): unity of command — "an employee should
receive orders from one superior only" — and the scalar chain, "the chain of
superiors ranging from the ultimate authority to the lowest ranks." Weber's
bureaucratic ideal type (*Wirtschaft und Gesellschaft*, 1922): a "firmly
ordered system of super- and subordination" with defined jurisdictional areas.

**Check-and-balance encoded.** The power to *decide* is split from the power
to *do*: work flows down, approval flows up, and no actor both performs and
authorizes the same act.

**Constraint check.** The tradition assumed slow, expensive communication (the
scalar chain exists partly because a message could not cheaply reach everyone)
and assumed the superior's scarce attention forces aggregation and summary. It
also assumed subordinates comply because their careers depend on it. With
agents: communication is nearly free, so depth of hierarchy loses its original
justification; and career compliance does not exist — an agent obeys
instructions it holds in context, and *unreliable invocation* means the chain
cannot be enforced by instruction alone. Attention scarcity, though, INVERTS
onto the human: in a mixed unit the scarce resource is human judgment, which is
exactly what the hierarchy should ration.

**Adapted form.** Keep hierarchy exactly one level deep for authority — a
human at the top, agents below — and enforce it in the substrate, never in the
prompt. This repo already states the adapted rule: FACTORY.md §2's "a gate is
opened by a human, or it is not opened," enforced by
`supabase/migrations/0047_factory_objects.sql` — `run_gates` is "the ONLY
table whose agent cage has no escape clause," so "the rule is then enforced by
Postgres rather than by an `if` in TypeScript that a later refactor can drop."
Deeper delegation chains (agent spawns agent, issue #92's Delegation pattern)
are fine for *work* but must never carry *authority*: `AuthorityPattern` in
`src/lib/dsl/core.ts` is the declaration vocabulary, and adoption is "ordered,
never ranked: start at human_gate, move only on recorded evidence the person
changed nothing."

**Use when.** Any decision that binds the org outward (a message sent, a gate
opened, money spent). Repo instance: the four-powers Approver in the LIFECYCLE
CONSTITUTION gap (`docs/record/gaps.jsonl` g-20260901-daef9b): "Approver
(human gate, exactly-one-accountable)."

---

## 2 · Separation of duties — from accounting and audit

**Source tradition.** Internal control in accounting. The COSO *Internal
Control — Integrated Framework* (1992, rev. 2013) names segregation of duties
a core control activity: no single individual should control all key stages of
a transaction — authorization, custody, and recording are held by different
hands — so that fraud requires collusion and error requires coincidence. The
register already holds this domain (analogy-register.md: "Internal controls &
audit", 3 terms, 1 tradition, 1 departure — a healthy row).

**Check-and-balance encoded.** No party both performs an act and attests to
it. Power over the *asset*, power over the *record*, and power to *authorize*
are three different roles.

**Constraint check.** The tradition assumed fraud — a human with incentives to
steal — and deterrence through the risk of being caught (career, prosecution,
shame). Agents have no incentive to defraud and no shame to deter, so the
*motive* half is gone. But the *error* half strengthens: an agent that built a
thing will narrate it in the flattering direction not from ambition but from
plain generation bias, and same-model agents checking each other reintroduce
the collusion the control was built against — not conspiratorial collusion but
**correlated blindness**, which produces the same audit outcome. Deterrence
must be replaced by *capability*: the control holds because the party CANNOT
do the second act, not because it would not dare.

**Adapted form.** Move the segregation from job descriptions into the
substrate and the declaration layer. This repo's four-powers table is exactly
this pattern adapted (gaps.jsonl g-20260901-daef9b): "Builder
(evidence=verbatim command output, never self-certifies) · Verifier
(independentOf builder, adversarial, diverse lenses) · Narrator (caged by
representation-by-kind …) · Approver (human gate, exactly-one-accountable)" —
with the named weak link that "today the orchestrator wore launcher+narrator,"
i.e. a duty-separation violation observed in the wild. The DSL expresses the
control as `DecisionParties.independentOf` — "Roles that must NOT be
accountable for this decision, because their work is what is being judged" —
and `compile()` refuses "self-assessment. A role cannot answer for a
judgement of its own work."

**Use when.** Anything where the output attests to its own quality: builds,
reports, ledgers. Repo instances: `run_gates` (0047), the Builder/Verifier
split, and CLAUDE.md's whole "Never claim completion" section, which is
separation of duties applied to *sentences*.

---

## 3 · Dual authorization — the four-eyes principle

**Source tradition.** Banking and payments control. The "four-eyes principle"
(Vier-Augen-Prinzip) as a *named* rule traces to German banking law and its EU
descendant — the KWG's dual-management requirement, carried into the EU Capital
Requirements Directive: certain transactions require two authorized individuals
to approve independently before execution. The Basel Committee's
operational-risk guidance (BCBS 96, 2003; BCBS 195, 2011) supplies only the
broader segregation-of-duties principle, not the named four-eyes rule —
attributing the rule to Basel conflates the two (citation tightened 2026-09-03
per the literature audit). Related to, but narrower than, separation of duties
— here both parties hold the SAME power and both must exercise it.

**Check-and-balance encoded.** A single point of judgment failure cannot
commit the org; the second signature is a redundant, independent check on the
first.

**Constraint check.** The tradition's whole value rests on the two judgments
being *independent* — two humans with different experience, different
incentives, different fatigue states. Two same-model agents are NOT two eyes;
they are one lens invoked twice, and the second approval adds latency without
adding independence — **pseudo-dual-authorization**. Cheap parallelism tempts
exactly this misuse: N agent approvals feel rigorous and measure nothing. It
inverts cleanly only when the two parties are *forced heterogeneous*: human +
agent, or two agents on different models / different context diets / different
adversarial briefs.

**Adapted form.** `dual_authorization` is already in the `AuthorityPattern`
enum ("two parties must agree"). The adaptation rule to declare beside it:
the two parties must differ in KIND or in LENS, declared, not assumed —
`PartyKind` ("person" | "agent") plus a lens declaration for agent–agent
pairs. A dual authorization satisfied by two invocations of one model should
be refused the way `compile()` refuses self-assessment.

**Use when.** Irreversible acts below the threshold that justifies a full
human gate — a candidate rung between `human_gate` and
`human_on_exception` on the adoption ladder.

---

## 4 · Peer review — from scholarly publishing and software inspection

**Source tradition.** Two citable strands. Scholarly peer review: referees
"assess the work of their peers" before publication (institutionalized by
journals since the Philosophical Transactions era; the modern form is
anonymous expert refereeing). Software: Fagan's formal inspection (M. E.
Fagan, "Design and code inspections to reduce errors in program development,"
*IBM Systems Journal*, 1976) — a structured reading by peers, with defined
roles (moderator, reader, author, inspector), finding defects the author
cannot see in their own work.

**Check-and-balance encoded.** Judgment of the work is held by parties who did
not produce it and have no stake in its acceptance; the author's
self-assessment is structurally distrusted.

**Constraint check.** The tradition assumed: reviewers are scarce and slow
(review is rationed), reviewers bring genuinely different expertise, and
reviewers are motivated by reputation within a community. With agents, the
scarcity assumption collapses — review becomes nearly free, which is a real
gain — but so does the diversity assumption: same-model reviewers share
blind spots, so unanimous agent approval is weak evidence exactly where
evidence is most needed. The Knight–Leveson experiment (J. Knight & N.
Leveson, "An experimental evaluation of the assumption of independence in
multiversion programming," *IEEE TSE*, 1986) is the citation-grade warning
from the software side: independently written versions failed on correlated
inputs far more than the independence assumption predicted — and those were
different human teams; same-model agents are strictly worse. Reputation
motivation is simply absent: an agent reviewer must be briefed adversarially
because nothing internal makes it want to find the flaw.

**Adapted form.** Force lens diversity by construction: each reviewer gets a
distinct brief (a distinct defect class, a distinct stakeholder to represent),
and an empty finding list is reported as "this lens found nothing," never as
"this is fine" — the repo's standing rule that *an empty finding list is not
"this builds"* (`src/lib/factory/buildability.ts` header), generalized. The
Verifier power in the four-powers table already specifies this: "adversarial,
diverse lenses."

**Use when.** Draft-quality outputs where defect-finding is the goal:
generated code, documents, plans. Repo instance: adversarial verify panels as
specified for the Verifier; `buildability.ts` is the degenerate one-lens case
done honestly ("every message there is a defect found, never a verdict").

---

## 5 · Consensus and equal-weight voting

**Source tradition.** Two citable strands — and they back DIFFERENT halves of
this pattern's name, which the first version of this file conflated (corrected
2026-09-03 per the literature audit). Consensus decision-making as practiced by
the Religious Society of Friends (Quaker business method): the group labors
until "the sense of the meeting" is reached; explicitly a NON-voting
discernment process that rejects majority voting — it backs the *consensus*
strand only and cannot be cited for equal-weight voting. Equal-weight voting's
formal warrant is Condorcet's jury theorem (*Essai sur l'application de
l'analyse à la probabilité des décisions rendues à la pluralité des voix*,
1785): if each voter is independently more likely right than wrong, majority
accuracy rises toward certainty as voters are added. The agent-side evidence
for the voting strand is self-consistency (Wang et al., "Self-Consistency
Improves Chain-of-Thought Reasoning," arXiv:2203.11171, 2022) — majority
voting over sampled reasoning paths works, but LLM errors are strongly
correlated, so it hits an error floor rather than driving error to zero:
Condorcet's independence premise failing empirically.

**Check-and-balance encoded.** No single member's judgment — including the
convener's — can commit the group; power is distributed across all members
equally.

**Constraint check.** Condorcet's theorem has the independence assumption IN
ITS STATEMENT, and that is precisely what same-model agents violate: N copies
of one model are one voter with N microphones, and their "majority" is
**pseudo-consensus** — the failure mode named in this catalog's brief and
licensed by Knight–Leveson (pattern 4). The Quaker method assumed something
subtler: that a dissenter pays a social cost for holding out, which keeps
dissent sincere and scarce. Agents pay no cost, so an agent briefed to dissent
will dissent forever (infinite patience), and one briefed to concur will
concur instantly — the *labor toward unity* that does the method's actual work
has no agent analogue. What survives: the human-side value of hearing all
lenses before deciding.

**Adapted form.** Never use agent voting as a decision procedure. Use it only
as a *measurement* procedure, and only with forced diversity: distinct models
or distinct declared lenses, disagreement REPORTED to the accountable human
rather than resolved by count. Convergence across genuinely different lenses
is evidence; convergence across one model is noise wearing a robe. In DSL
terms: consensus never fills `authority` — a panel is `consulted`
(two-way, before), the decision stays with the one `accountable` party.

**Use when.** Estimation, ranking, risk surfacing — tasks where a spread of
readings informs a human decision. Not for: gates, approvals, anything
binding.

---

## 6 · Master–apprentice

**Source tradition.** The craft-guild apprenticeship of medieval Europe —
indentured years under a master, progression apprentice → journeyman → master,
with the masterpiece as the exit exam. The modern citation-grade account is
Lave & Wenger, *Situated Learning: Legitimate Peripheral Participation*
(Cambridge UP, 1991): newcomers learn by peripheral-but-real participation in
a community of practice, absorbing tacit skill that is "not made explicit"
through observation and graduated responsibility.

**Check-and-balance encoded.** Authority is earned through demonstrated,
time-accumulated competence; the novice's work is supervised until the
community certifies otherwise. It balances speed against safety: the
apprentice does real work, but the master answers for it.

**Constraint check.** This pattern INVERTS most completely of any in the
catalog. It assumed: the apprentice tires (so the master rations their load),
the apprentice accumulates tacit skill across years (the whole point), the
apprentice's career depends on certification (the incentive), and skill lives
in the person. With agents: the "apprentice" never tires and costs almost
nothing to parallelize — but it **never accumulates tacit skill across
sessions unless the harness stores it**. Every session is day one of the
apprenticeship. There is no journeyman rung reachable by experience, because
there is no experience; there is only what got WRITTEN.

**Adapted form.** The apprenticeship is transferred from the member to the
*harness*: the unit's accumulated craft lives in files an agent loads at
session start — this repo's whole documentation regime is that transfer.
CLAUDE.md's rules, `docs/record/lessons.md`'s dated stories, the
skills' station walks: these are the master's tacit knowledge made explicit
precisely because the apprentice cannot absorb it any other way. The
progression ladder survives in adapted form as the `AuthorityPattern` adoption
rule — "start at human_gate, move only on recorded evidence the person changed
nothing" — which is journeyman certification re-cut: the ROLE earns autonomy
(a recorded property of the unit), never the member. Issue #92's
maturity-ladder note ("patterns earn promotion … by instances") is the same
adaptation at the pattern level.

**Use when.** Onboarding a new capability into a standing unit: run it
human_gated, record what the human changed, promote the role's authority on
evidence. The check-and-balance is the RECORD, so a unit whose harness stores
nothing cannot run this pattern at all — it can only cosplay it.

---

## 7 · Quality circles — from Japanese TQM

**Source tradition.** Kaoru Ishikawa's quality-control circles (JUSE, Japan,
from 1962; Ishikawa, *What Is Total Quality Control? The Japanese Way*, 1985):
a small group of frontline workers who meet voluntarily and regularly to
identify, analyze, and solve quality problems in their own work area, using
simple analytic tools (the Ishikawa diagram among them), with proposals going
to management.

**Check-and-balance encoded.** The power to *diagnose the process* is given to
those who run it, balancing top-down process design with bottom-up
correction; management keeps the power to adopt, workers gain the power to
propose.

**Constraint check.** The tradition leaned on morale and ownership —
voluntariness was load-bearing, because a conscripted circle produces
compliance theater — and on workers' accumulated floor knowledge. Agents have
no morale to build and no floor knowledge that persists (pattern 6's
inversion), so the *voluntary, meeting-shaped* form is empty for them. What
survives is the structural insight: the party closest to the defect is the
cheapest detector of it, and a channel must exist for detection to become
proposal WITHOUT the detector needing authority to adopt.

**Adapted form.** Replace the meeting with the ledger. An agent that hits
friction records it at the moment of contact — this repo's `/gap` capture
("into docs/record/gaps.jsonl in one line, the moment it is noticed") and
`docs/record/lessons.md` are the circle's minute-book without the circle —
and adoption stays a human power (the sponsor's gate on each judged gap). The
voluntariness constraint transposes: for agents the risk is not conscription
but NON-INVOCATION (an agent can know the capture rule and not invoke it), so
the harness must mechanize detection the way SKILL.md's `vocab-drift.mjs`
does for coinage — "a filter so the population cannot be claimed empty from
memory, never a verdict."

**Use when.** A standing unit that runs the same line repeatedly and should
get better at it: the improvement loop is capture → judged record → human
adoption. Repo instance: gaps.jsonl itself, with `kind:"judged"` marking the
management-adoption step.

---

## 8 · Red teams — from military wargaming and security

**Source tradition.** Military red teaming: an element that plays the
adversary against friendly ("blue") forces in wargames — institutionalized in
the U.S. Army's University of Foreign Military and Cultural Studies (Fort
Leavenworth, est. 2004 after the Iraq intelligence reviews) as "applied
critical thinking" to challenge plans and assumptions; carried into security
as penetration testing and adversarial review.

**Check-and-balance encoded.** The plan's authors do not get to be the plan's
only critics; a party is CHARTERED to attack, so that dissent is a role rather
than a career risk.

**Constraint check.** The tradition exists largely BECAUSE of human social
costs: staff officers would not challenge the commander's plan, so challenge
had to be institutionalized to be safe. Agents have no such inhibition to
overcome — an agent briefed to attack, attacks — so the pattern's original
justification thins. What replaces it is stronger: the red team's value now
rests entirely on lens independence, and a same-model red team attacking a
same-model blue team shares its blind spots (the Knight–Leveson correlation
again) — it will find the flaws the model can see and systematically miss the
ones it cannot. Infinite patience is a genuine gain (an agent red team
exhausts an attack surface a human team samples), and shamelessness cuts both
ways: no attack is too embarrassing to try, and no finding is softened for
the room.

**Adapted form.** Charter the red team with lenses the builder demonstrably
lacks: different model where possible, different context diet always (give it
the artifact and the claim, never the builder's reasoning — issue #92's
response-only interface: "a subagent exposes its RESULT, never its thinking"),
and a brief enumerating defect classes rather than "find problems." Report
findings as findings, never as a verdict (the `buildability.ts` rule). The
four-powers Verifier — "independentOf builder, adversarial, diverse lenses" —
is a standing red team by construction.

**Use when.** High-stakes claims before a human gate: a demo narrative, a
security posture, a "this is ready." Repo instance: the demo-ops objection
desk (gaps.jsonl g-20260901-dc6eae) is a red team pointed at a pitch.

---

## 9 · RACI — responsibility assignment

**Source tradition.** The responsibility-assignment matrix of postwar
management practice, standardized in the PMI's *PMBOK Guide* as the RAM/RACI
chart: for each activity, exactly who is Responsible (performs), Accountable
(answers for the outcome — one per activity), Consulted (two-way, before),
Informed (one-way, after).

**Check-and-balance encoded.** Ambiguity of ownership is the power failure
RACI targets: "exactly one accountable" prevents both the orphan decision
(nobody answers) and the diffuse one (everybody does, so nobody does).

**Constraint check.** RACI assumed accountability BITES — the accountable
party's career and standing are on the line, which is what makes the A more
than a letter. An agent can hold R, C, and I natively (it performs, it can be
consulted, it can be informed), but an accountable AGENT answers with
nothing: no stake, no standing, nothing forfeitable. This is the one cell of
the matrix where agent equivalence — core.ts's ruling that "an agent is
shaped like a person in every property this layer cares about, and differs in
exactly one" — is under real strain: accountability is close to that one
differing property. It also assumed people know their letters; agents'
unreliable invocation means the matrix must be enforced at compile/validation
time, not remembered.

**Adapted form.** Already adopted, deliberately, in `src/lib/dsl/core.ts` —
"THE BORROW IS RACI — … taken with its own definitions rather than re-cut" —
with the enforcement the human version never had: `compile()` refuses two
accountables, refuses undeclared role references, and refuses an accountable
who is also declared `independentOf` (self-assessment). The strained cell is
handled by the ladder: while `authority` sits at `human_gate`, the A on a
binding decision is effectively human even when an agent performs; an agent-A
becomes honest only where recorded evidence moved the authority pattern, and
even then the appeal chain terminates at a person. The distinction core.ts
draws between ABSENT ("not yet decided") and explicit `human_gate` ("CHOSEN")
is what keeps this auditable.

**Use when.** Every standing unit, as the substrate the other patterns are
declared in — the other eleven patterns in this catalog all compile down to
some arrangement of `parties`, `authority`, `performers`, and `independentOf`
(the count read "eight" until 2026-09-03; patterns 10–12 arrived after).

---

## Recommendation for a standing DEMO-OPS unit

For the sponsor's gate — the demo-ops unit as specified in gaps.jsonl
g-20260901-dc6eae (strategist, presenter-craft, brand voice, objection desk,
audience-empathy; "the CEO's human_gate on message"). Three patterns fit it
specifically; the rest of the catalog stays on the shelf until a task shape
calls for it:

1. **RACI with a single accountable role (pattern 9)** as the unit's skeleton.
   Five roles, declared in the DSL's existing vocabulary; exactly one
   accountable role for the delivered message (the sponsor's own candidate
   name for it is "showrunner" — his gate, per the gap record). Compiles into
   `roles` / `performers` / `parties` today with no new vocabulary.

2. **Red team as a standing role, not a phase (pattern 8).** The objection
   desk IS the red team; the adaptation it owes is lens independence —
   response-only briefing (artifact and claim, never the strategist's
   reasoning) and an enumerated objection-class brief, so it does not become
   the strategist's echo. Declared as `independentOf` the message-crafting
   roles on any go/no-go decision.

3. **Stage-gate on the outward act — hierarchical approval collapsed to one
   human gate (pattern 1).** Nothing the unit produces reaches an audience
   without the CEO's `human_gate` on message — already the gap record's
   specification, and the one authority pattern the adoption ladder permits a
   new unit to start at. The Cooper-style multi-gate cascade is NOT
   recommended here: with agent members, intermediate gates cost human
   attention (the scarce resource) without adding independence; one gate at
   the boundary where the org commits outward is the whole hierarchy needed.

Quality circles (pattern 7) is the natural fourth once the unit has run two or
three demos — the capture→judged→adopt loop over what landed and what fell
flat — but it has nothing to circle until there are performances on record.

What was deliberately NOT recommended: consensus among the five roles
(pseudo-consensus risk is maximal in a unit likely staffed same-model — the
panel is `consulted`, the showrunner-role decides, the CEO gates), and
master–apprentice autonomy promotion (premature until the harness stores
demo-craft the way lessons.md stores engineering craft; a unit with no
memory shelf cannot earn rungs).

---

*Written 2026-09-01 on `anak_dev_ui`. A **record** by the age test — dated
readings of named sources against a named constraint table; what would make it
untrue is a source misquoted or a constraint misread, not the repo moving.
Naming (department vs clan, showrunner, all role names) is reserved to the
sponsor throughout.*

## 10 · Dispatch-and-continue, with a homecoming junction *(the sponsor's coin, 2026-09-01 — appended after the catalog's first delivery)*

**Source tradition:** concurrent engineering / set-based design (Toyota's
parallel exploration of alternatives while the main line proceeds), and the
military "reconnaissance pull" — the main body advances on current best
knowledge while scouts range; contact with scout intelligence is a DECISION
POINT, not an automatic course change.

**The check-and-balance:** discovery and execution are separated into lanes
so neither blocks the other; the RETURN is governed — every homecoming is
classified at a three-exit junction: **absorb** (update quietly) ·
**escalate** (human picks the path) · **adjudicate** (an agent independent
of BOTH the builder and the researcher weighs alternative against incumbent
on stated criteria).

**Human-assumption check:** the tradition assumed scouts are expensive and
slow (so you send few, late) and that the main body resents rework (career
and sunk-cost incentives against absorbing contradicting intelligence).
Agents invert both: scouts are cheap and fast (dispatch early, often), and
the builder has no ego — but a WORSE failure appears: the builder judging
its own path against the challenger is self-assessment wearing a junction's
clothes, and it fails silently in the incumbent's favor.

**Adapted form:** dispatch freely; the ledger records each lane's question
and what it feeds; the harness's task-notification IS the homecoming; absorb
and escalate run today (five instances 2026-09-01: the RC fact-check
mid-draft correction, the divergence report, the preflight re-run, the Buzz
spike, the seat check-in). **The adjudicate exit is the unclimbed rung** —
wire it with the LANDING_LINE verifier machinery post-flag, never as the
builder's own judgment.

**Use when:** the unknown is scoped enough to brief, the main lane has its
own obligations, and the answer could change course — i.e., most real work.

## 11 · Multiagent debate *(added 2026-09-03 after the literature audit; Anak approved)*

**Source tradition.** Du, Li, Torralba, Tenenbaum, Mordatch, "Improving
Factuality and Reasoning in Language Models through Multiagent Debate,"
arXiv:2305.14325 (2023; ICML 2024). Unusually for this catalog, the
crystallization IS the agent paper — the mechanism has argumentation-theory
pedigree, but its citable form was written for language models: "multiple
language model instances propose and debate their individual responses and
reasoning processes over multiple rounds to arrive at a common final answer."

**Check-and-balance encoded.** Mutual revision under scrutiny: every
participant's answer is exposed to every other participant's full reasoning,
and every participant must revise (or defend) over rounds. No answer survives
unexamined, including the eventual winner's. This is what distinguishes it
from the catalog's neighbours: peer review (pattern 4) is *asymmetric* — a
reviewer judges an author's artifact and the roles do not swap; consensus
voting (pattern 5) is *independent aggregation* — votes are cast without
cross-influence and then tallied. Debate is *symmetric, iterative,
convergent*: the cross-influence is the mechanism, not the contamination.

**Constraint check.** The agent evidence is direct and from the source paper:
debate "significantly enhances mathematical and strategic reasoning" and
"improves the factual validity… reducing fallacious answers and
hallucinations." But the catalog's standing constraint bites here exactly as
the 2026-09-03 audit's cross-cutting finding states: same-model debaters share
blind spots, so a debate among N copies of one model can converge on the
shared error as fluently as on the truth — convergence is then the one lens
agreeing with itself at length, and the rounds add confidence without adding
independence. Human debate assumed the debaters brought different knowledge
and different stakes; agent debate must MANUFACTURE that difference or it is
theater with turn-taking.

**Adapted form.** Use debate as a *draft-improvement* procedure, never as a
decision procedure — the same boundary pattern 5 draws for voting. Force
heterogeneity where it matters (different models, or at minimum different
declared lenses and context diets), surface the final-round DISAGREEMENT to
the accountable human rather than reporting only the converged answer, and
never let "the debate converged" stand as verification — convergence across
one model is the noise-in-a-robe failure from pattern 5, iterated. In DSL
terms the debating panel is `consulted`; `authority` is untouched.

**Use when.** Reasoning-heavy drafts where the first answer is likely wrong in
a way a second reading can catch: derivations, estimates, plan critiques —
upstream of, not instead of, a human gate.

## 12 · SOP-structured assembly line *(added 2026-09-03 after the literature audit; Anak approved)*

**Source tradition.** Sirui Hong et al., "MetaGPT: Meta Programming for a
Multi-Agent Collaborative Framework," arXiv:2308.00352 (ICLR 2024, Oral):
"MetaGPT encodes Standardized Operating Procedures (SOPs) into prompt
sequences… allowing agents… to verify intermediate results and reduce errors,"
on "an assembly line paradigm." The SOP itself is a heavily established
operations/quality construct (ISO, manufacturing practice); MetaGPT
crystallizes porting it into agent teams. Corroborating family evidence:
ChatDev (Qian et al., 2023).

**Check-and-balance encoded.** Error containment at each staged handoff: the
sequence of operations and the SCHEMA of the artifact passed between stations
are fixed in advance, and each stage's output is verified before the next
stage consumes it — a defect is caught at the station that made it, not three
stations downstream wearing the later stations' work. Distinct from RACI
(pattern 9), which is a static *responsibility* matrix (who owns what); SOP
fixes the orthogonal axis of *sequence and handoff shape*. Distinct from
dispatch-and-continue (pattern 10): sequential staged handoff, not concurrent
lanes with a homecoming.

**Constraint check.** Agent evidence from the source paper: with GPT-4,
Pass@1 of 85.9% on HumanEval and 87.7% on MBPP, ahead of GPT-4 alone and
prior code LLMs. The tradition assumed workers deviate from procedure
(fatigue, shortcuts, judgment calls), so the SOP's value was compliance;
agents follow an encoded sequence natively, so that half is free — but the
audit's cross-cutting correlation finding lands on the VERIFY half: a station
verifying the previous station's artifact on the same model shares its blind
spots, so inter-station verification must be grounded in the artifact itself
(files read, commands run — the `buildability.ts` discipline: findings, never
verdicts) rather than in a same-model reading that will miss what the writer
missed.

**Adapted form.** Karant already embodies this pattern — the addition NAMES
what the product practices rather than proposing anything new. Factory V2's
eleven-station line (FACTORY.md §17; `src/lib/factory/v2-model.ts`) is an
SOP-structured assembly line by construction: fixed station sequence, typed
artifacts between stations, stops where a person rules, and station checks
that read files rather than trusting the upstream station's account of
itself. The adaptation the literature owes US here is thin; what the catalog
gains is the citation-grade name and the evidence that the shape measurably
outperforms a single agent doing everything in one breath.

**Use when.** Repeatable multi-stage production where the handoff artifact can
be schematized and each stage's output can be checked against the artifact
itself: document lines, code-generation lines, ingest pipelines. Repo
instance: the eleven stations, walkable at `src/app/(app)/factory-v2/`.
