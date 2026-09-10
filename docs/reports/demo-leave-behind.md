# Karant — leave-behind draft (one page)

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

*Draft for the sponsor to send after the 2026-09-03 meeting. Placeholders in
[brackets] are to be filled with what actually happened on the day. English
text by design — translation into Thai is the sponsor's call, and no Thai has
been drafted here. The banner above is for this draft document; whether the
sent version carries it is the sponsor's decision.*

---

## Karant

**Karant is workflow-runtime infrastructure for human-in-the-loop workflow
creation.** It runs the parts of a software-delivery workflow that do not
need human judgement, prices the work before spending anything, and stops —
enforced in the database, not in the interface — at exactly the points where
a decision belongs to a person. It is built on a corpus of real Thai
government software-delivery documents, and its defining behaviour is
honesty about its own limits: it refuses, by name, rather than guessing.

## What you saw on [date]

- **A request became a priced plan before any money was spent.** [Fill in:
  the request used, the cost floor/ceiling shown, the number of human
  decision points listed.]
- **The machine committed only to what the request actually said.** Every
  obligation it took on was a verbatim quote from your request — anything it
  could not quote, it dropped rather than invented.
- **The run stopped and waited for a person.** [Fill in: which decision it
  stopped at, who answered, what was decided.] No agent or automated process
  can open these gates; only a person can. In our rehearsal, a run waited
  seven hours at a gate and resumed cleanly.
- **The finished run described itself honestly.** The summary carries a
  banner stating exactly what was and was not done — drafted, not tested,
  not reviewed — with the per-workflow costs beside it. [Fill in: the total
  ledger cost of the live run.]
- **A run from three days earlier sat beside the live one** — total cost
  $0.86, completed — showing the same machinery as a repeatable record, not
  a staged performance.

## The answer contract — three states, never two

When Karant is asked a question about a document corpus, every answer is one
of exactly three things:

1. **Answered** — the documents state it. You get a verbatim quote (Thai
   quotes stay in Thai — a translated quote is not a citation) plus an
   anchor resolving to a specific page, clause, or cell in a real file.
   A citation that cannot be resolved is removed, never shown.
2. **Silent** — the relevant documents are indexed, and they do not address
   the question. Karant says so instead of improvising.
3. **Absent** — the document that would answer was never uploaded. Karant
   names the missing file.

The check for whether the documents can answer runs *before* any search —
because a system that searches first will always find a reason to answer.
Reporting a missing clause as a missing obligation is the worst output this
product could produce, and it is engineered against.

## What Karant does not claim

Karant produces drafts. It does not claim generated code works, that tests
pass, or that a deliverable satisfies a contract — those are human
judgements, and every output says so on its face. We believe that is the
right posture for work that ends up in front of a government client.

## Possible next steps — whichever fits, at your pace

- **A working session on your own documents** — upload a finished project's
  corpus and see the three-state contract against material you know.
- **A deeper technical conversation** — tenant isolation, the database-level
  gate enforcement, and cost metering, with the test evidence on the table.
- **The data-residency and PDPA conversation** — data is hosted in Singapore
  today; if Thai residency matters for your clients, we would rather discuss
  that openly early than late.
- **Nothing yet** — this document is meant to be enough to think with.

[Sponsor contact details]
