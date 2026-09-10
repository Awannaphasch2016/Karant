# Yuanta discovery questions — what to ASK them, Wed 2026-09-02

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

The sponsor has said he does not clearly know how this team works together —
and neither do they. So the demo doubles as discovery: the last third of the
meeting (`demo-plan.md`, act 5) is theirs to talk and his to listen. These
questions are ordered to run as a conversation, not a survey. Each carries a
**listen-for** — the shape in their answer that becomes a candidate Karant
workflow — because the `yuanta` tenant already exists in karant-stage
(P'Kob manager, P'Top senior; phantom seats, declared as such in
`docs/record/phantom-roster-2026-0901.md`) waiting for exactly this content.

The posture throughout: **ask about their work, never pitch during their
answer.** Every answer is worth more than another minute of demo. Capture
verbatim phrases — a workflow named in their own words is a workflow they
will recognise when it comes back as a proposal.

---

## Opening frame (say once, then ask)

*"You each run a world — algo research, the database, clients, DR and
market-making, the robot portfolios. I showed you how I run mine. I'd like
to understand how yours connect, because that's the part no demo of mine can
know."*

## A. The five worlds — one question each

1. **To the algo-research member:** "When a strategy idea becomes something
   the desk actually runs — what are the steps between your notebook and
   live, and who has to say yes along the way?"
   *Listen for:* the approval chain. Every "X has to sign off" is a **human
   gate**; the stretch between gates is the machine-runnable part. This is
   the most direct workflow-shaped answer available in the room.

2. **To the database member:** "When someone needs data from you, how does
   the request arrive, and how do you know what they actually meant?"
   *Listen for:* requests arriving as chat messages with lost context — the
   classic un-versioned handoff. A request → clarification → delivery loop
   with the clarification as a gate is a natural first line.

3. **To the client-facing member:** "When a client asks something that needs
   the desk's knowledge — how long does the answer take, and how much of
   that is you waiting on the others?"
   *Listen for:* the waiting. "Waiting on you" is the thing Karant defines
   once and derives (`src/lib/workflow/attention.ts`) — if their answer is
   "I chase people", that is the attention surface's pitch made for us.

4. **To the DR / market-making member:** "The DR product carries documents —
   prospectuses, filings, terms. Where do those live, and who can answer a
   question from them without asking you?"
   *Listen for:* "only me." A corpus with a bus-factor of one is the
   three-state answer contract's home ground, and DR documents are the most
   document-shaped material in the room.

5. **To the robot-portfolio member:** "When one of the robot-traded
   portfolios does something surprising at 2 a.m. — what is the runbook,
   and is it written down or is it you?"
   *Listen for:* runbooks-in-heads. An incident-response sequence with a
   named escalation point is a workflow with its gate already implied — and
   "the document that would answer was never written" is Karant's Absent
   state as a discovery finding.

## B. The seams — where the worlds touch

6. "Pick the last piece of work that needed three or more of you. How did
   it move between you — and where did it sit still?"
   *Listen for:* the sitting-still. Dead time between people is the
   coordination pain they named in the abstract, made concrete and dated.

7. "When work is handed from one of you to another, what actually travels —
   a file, a message, a meeting, a walk to a desk?"
   *Listen for:* the artifact of handoff. If the answer is "a conversation",
   the handoff has no record — which is why nobody knows how the team works
   together, including the team.

8. "Is there a question each of you gets asked repeatedly that you wish
   would stop arriving?"
   *Listen for:* the FAQ each world answers by hand. Repeated questions
   over stable documents are the Ask surface's exact shape.

9. "When someone joins — or covers for one of you on leave — how long
   before they can act alone, and what do they read to get there?"
   *Listen for:* "there is nothing to read." Onboarding time is the price
   of the unwritten corpus; it converts the documents pitch from hygiene
   into headcount economics, their native unit.

## C. The boundary — what they would never automate

10. "What in your work should *never* be automated — where a human must
    decide, no matter how good the tools get?"
    *Listen for:* everything they name is a **gate, not an objection**.
    This question is the demo's thesis run in reverse: Karant's design
    assumes their answer is non-empty, and their list is the gate
    inventory for any workflow proposed later. Take it down verbatim.

11. "And the mirror: what do you each do today that feels beneath the
    judgement you're paid for?"
    *Listen for:* the machine-stretch inventory — the complement of the
    gates. Between an answer to 10 and an answer to 11, a workflow line
    draws itself.

12. "If the five of you had one shared place that could answer questions
    about the desk's documents — and would say 'that was never written
    down' when it wasn't — what is the first question you would ask it?"
    *Listen for:* their first query is the pilot's acceptance test. If it
    lands in the Absent state, better still — the pilot's first deliverable
    is the list of what the desk has never written down.

---

## After the meeting — what their answers become

Each captured answer maps to one of three things, and nothing else should
be promised in the room:

- **A gate list** (from Q1, Q10): the human decisions, in their words —
  the skeleton of any Yuanta workflow line.
- **A corpus list** (from Q4, Q5, Q9, Q12): which documents exist, where,
  and which are missing — the ingest conversation, and the honest scope of
  what Karant can hold (documents, never their numbers — objection Y3).
- **A first-workflow candidate** (from Q2, Q6, Q8): the smallest handoff
  that hurts weekly. One workflow, their vocabulary, their gates, in the
  tenant that already carries their name.

The close that follows is run 1's leave-behind pattern: a working session on
their own documents, a deeper technical conversation with the test evidence
on the table, or nothing yet — at their pace. A discovery meeting that ends
with *their* map in *their* words has already paid for the slot.
