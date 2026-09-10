# Yuanta objection map — Wed 2026-09-02

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

Objections the quantitative department of a brokerage is likely to raise,
with honest answers. Where a run-1 answer transfers
(`docs/reports/demo-objections.md`, O1–O14), it is reused and marked
**[reuse: On]**; answers written for this audience are marked **[new]**.
The house rule stands: where there is no honest answer, the scripted answer
is "we do not solve this today" — the refusal is the brand, not a weakness.

---

## Y1. "Our trading data — strategies, positions, client flow — is the crown jewels. Why would any of it go near this?" **[new, built on O7/O8]**

**Honest answer.** It should not, and the demo does not ask it to. Karant
holds *documents* — the paper around your work, not the work's numbers (see
Y3). For what it does hold: isolation is enforced in the database itself, not
the interface — 23 RLS isolation invariants, 23/23 on 2026-08-06, run
destructively against a live database with the policy layer engaged
(`scripts/rls-test.mjs`); search is asserted single-tenant (migration
`0032`); the AI agent reaches the database through one route under the same
policies, and the one table controlling human gates has no agent escape
clause at all (migration `0047`, tested behaviourally). **[reuse: O7, O8]**

**Do not claim.** "Unhackable", "audited" — the invariants are our own tests,
run by us; no third-party audit exists. Say exactly that if pressed (O8's
rule). And never improvise that trading data *could* go in "later" — that is
a scoping conversation, not a stage line.

## Y2. "Where does the data live, and who else sees it? We answer to the SEC." **[new framing, reuse: O4/O13]**

**Honest answer.** Supabase, region `ap-southeast-1` — **Singapore**. That is
a cross-border transfer and we say so plainly rather than around it. What
exists today: per-org, human-chosen AI model with an append-only audit of
every change (migration `0006`); a provider that adds sub-processors cannot
be selected silently (`provider-checks`); machine access is per-connection,
revocable, with expiry (migrations `0039`, `0054`). Document flow to a model
vendor is real and named, not hidden. Thai residency and regulator-specific
requirements: **we do not solve this today** — it is the early open
conversation we would rather have than defer. **[reuse: O4 verbatim on
residency; O13 on vendor change]**

**Do not claim.** Any compliance certification, any regulator sign-off, any
"we can self-host" improvisation — the last is flagged internally as a
locally sensible idea that silently destroys a non-negotiable.

## Y3. "Our data is numbers, not documents. What is this to us?" **[new]**

**Honest answer.** Agreed — and Karant does not want your numbers. Your tick
data, positions, and models stay exactly where they are; Karant has no claim
on them and would be the wrong tool for them. What a five-person quant desk
runs on that *is* documents: research notes and backtest write-ups, model
documentation, runbooks for the robot-traded portfolios, DR prospectuses and
filings, compliance correspondence, the handoff knowledge that today lives in
one person's head per world. The pain the team named — five members who do
not clearly know how they work together — is not a data problem; it is a
documents-and-workflow problem, which is the only problem Karant claims. The
three-state contract applies unchanged: an obligation your documents state,
quoted with an anchor; a question they are silent on, said so; a document
never written, named as missing. The last state may be the most valuable one
here — it is an inventory of what the team has never written down.

**Do not claim.** Any analytics, backtesting, signal, or market-data
capability. One sentence of that and the room is right to stop listening.

## Y4. "Latency? Cost? We think in microseconds and basis points." **[new on latency; reuse: O1 on cost]**

**Honest answer.** Karant is nowhere near your trading path and never will
be — nothing here executes, routes, or touches an order. Latency in the
trading sense does not apply, and no latency figure is claimed because none
is measured (the house rule: no throughput or turnaround numbers exist —
O11). Cost is the better-instrumented story: every paid step is gated and
metered to a ledger with idempotency keys; a workflow chain prices itself
*before* spending; the rehearsal chain's real, ledger-read total was
**$0.86**. On ingest, OCR runs only on pages measured to lack a text layer —
$0.78 per measured project versus $5.51 ungated, a ~7× gate. **[reuse: O1]**

**Do not claim.** Any response-time number, and never estimate cost from
file size (a measured 300 KB DOCX held 428 characters of text).

## Y5. "What about hallucination? We know what these models do." **[reuse: O2, O3]**

**Honest answer.** Run-1's answers transfer whole. A citation the system
cannot resolve against the actually-retrieved chunks is **dropped, not
rendered** — five distinct failure reasons, each recorded (`cite.ts`, 18
checks). And no claim is made that an answer is *right*: the guarantee is
narrower and checkable — three states, never two, with the coverage check
running **before** retrieval, because a system that searches first will
always find a reason to answer. For this audience, add the framing they will
recognise: reporting absence of a clause as absence of an obligation is named
in the spec as the worst possible output — the document-world version of
mistaking "no signal found" for "no risk exists."

**Do not claim.** "The citations are always right" (the mechanism guarantees
a rendered citation resolves to retrieved text, not that the sentence it
supports is true), and "the AI is right" in any form.

## Y6. "Model risk. Who validated this model? What's your model-risk framework?" **[new — their vocabulary, our mechanisms]**

**Honest answer.** In their terms: Karant treats the LLM as an **unvalidated
model and constrains it accordingly**, rather than claiming validation it
does not have. The controls are structural, not statistical: outputs must
resolve to retrievable evidence or be dropped; the model cannot act past a
human gate (enforced in Postgres, not in the prompt); every paid call is
metered and capped, with the cap tested *as a cap*; model choice per
organisation is a human decision with an append-only audit trail; and the
product's own writing rules forbid claiming outcomes that were not verified
— every generated document carries a banner saying what was and was not
done, pinned character-for-character by a guard. What does **not** exist:
accuracy benchmarks, error-rate statistics, a validation study. We would
rather say that plainly than manufacture one in a meeting.

**Do not claim.** Any accuracy percentage, any benchmark versus other
models, any suggestion the never-claim discipline substitutes for the
statistical validation their regulators mean by the term. It is a
containment posture, and honestly described as such.

## Y7. "We're quants. We could build this ourselves in a month." **[new]**

**Honest answer.** The chat-over-documents part — yes, faster than a month,
and we would not argue. What took the time is everything that makes it safe
to put in front of someone else: the coverage gate that refuses *before*
searching; citation resolution with five recorded drop reasons; tenancy
enforced in the database under destructive test; human gates no agent can
open; metering with a tested spend cap; and the Thai-text engineering
(NFC-once, segmentation on both sides, a measured finding that trigram
similarity scores ค่า/"cost" and ค้า/"trade" as identical). The honest
framing: the build-vs-buy line for a RAG demo is very low; the line for a
*refusal machine with an audit trail* is where the months went. And half of
what today's meeting showed is not software at all — the async working
style is a practice, and a practice cannot be cloned from a repo. **[partial
reuse: O5's "a chat model answers; this is a runtime that also refuses,
prices, stops, and records"]**

**Do not claim.** "You couldn't build it" — they could, and saying otherwise
to five engineers is an own goal. The claim is about where the time actually
goes, with the mechanisms named.

## Y8. "Why not just use ChatGPT / Copilot? We already have licences." **[reuse: O5]**

**Honest answer.** Transfers verbatim from run 1: a chat model answers; this
is a runtime that also **refuses, prices, stops, and records**. The four
concrete differences — the pre-retrieval coverage gate, database-level
tenancy, human gates the machine cannot open, a ledger with a tested cap —
plus the Thai-specific engineering. For this room, the sharpest single
contrast: ask the chat window a question its sources cannot answer and watch
it answer anyway; that is the exact behaviour the coverage gate exists to
kill.

**Do not claim.** "Better answers than ChatGPT" — no benchmark of that
comparison exists (O5's rule).

## Y9. "If we start a pilot, are we locked in? And who sees our documents at your end?" **[reuse: O9, plus new access note]**

**Honest answer.** O9 transfers: what you get back is ordinary files — plain
folders, plain ZIPs, no proprietary format between you and your own
material. Machine access is self-service, per-connection, revocable, with
expiry. On the access question: tenancy means your org's documents are
walled at the database policy layer; platform-operator access is an honest
"the operator of the database can, as with any hosted service — which is why
the residency and hosting conversation (Y2) is one we raise ourselves."

**Do not claim.** A one-click export-everything migration story — none is
built (O9's rule). "Nobody at all can see it" — false for any hosted
service, and this room knows it.

## Y10. "What happens when it fails?" **[reuse: O14]**

**Honest answer.** Transfers whole: it fails out loud. Refusals are visible
states; a stalled loop raises its own ask; a run that hits its rework
ceiling is packaged *with* its failure named rather than a success it did
not earn; the rehearsal chain survived a 7-hour human pause and resumed. If
anything breaks during today's demo, the abort is the answer performed live.

**Do not claim.** "It never fails." The claim is it does not fail *silently*
— and the silent-failure mode of its own database layer (a refused write
reporting success with zero rows) is specifically checked for.

---

## The spine, adapted for this room

Run 1's spine holds: **every answer resolves to a page, clause or cell in a
real file — or names the file that is missing — and the machine cannot open
its own gates.** For quants, the one-line translation worth rehearsing:
*it is a system that knows the boundary of its own evidence and will not
trade outside it.* That sentence is accurate — both halves map to enforced
mechanisms above — and it is the only borrowing from their vocabulary the
demo should permit itself.
