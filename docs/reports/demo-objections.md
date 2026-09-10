# Demo objection map — Thu 2026-09-03, 10:00 BKK

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

Prepared for the sponsor ahead of the client demo. Scope: the 10–15 objections
a Thai software-house audience is most likely to raise while watching the
rehearsed 9-step walk (`/home/codespace/.claude/cockpit/rehearsal/demo/dry-run.md`).
For each: the honest answer and the mechanism behind it, what to SHOW when the
demo can show it, and what must NOT be claimed — with the rule that forbids it.
Every number here is a measured number with its source named. Where we have no
honest answer, the scripted answer is "we do not solve this today" — that
refusal is the brand, not a weakness.

---

## O1. "What does this cost to run?"

**Honest answer.** Every paid step is gated and metered. The rehearsal chain —
the fixture on screen in step 9 — cost **$0.86 total**, and that figure is read
from the usage ledger, not estimated (`src/lib/usage/ledger.ts` is the only way
`usage_ledger` is written; every metered call carries an `idempotency_key`).
On ingest, OCR runs only on pages that measurably lack a text layer: on the
measured corpus that is **78 pages ≈ $0.78 per project after dedupe**, versus
**$5.51** ungated — the gate is worth ~7× (measured 2026-07-30,
`scripts/s0-text-layer.py`, recorded in `docs/spec/PHASE-1.md` §1).

**Show.** Step 2 — Calculate prices the chain *before* anything is spent
("the machine prices itself before it spends"). Step 7 — the per-workflow
costs on the finished summary. If asked mid-run, open the ledger figure.

**Do not claim.** Never quote the chain counter as the cost — **F11**: the
fuse under-reads; the ledger is truth. And never estimate cost from file size
(CLAUDE.md Cost gates: a 300 KB DOCX in the corpus holds 428 characters of
text; 331 KB is embedded fonts).

## O2. "What if the AI hallucinates a citation?"

**Honest answer.** A citation the system cannot resolve is **dropped, not
rendered**. Every citation the model returns is re-checked against the chunks
actually retrieved, and there are five distinct failure reasons, each recorded:
out of range, unretrieved (citing something it was not shown), not citable
(OCR transcriptions and image captions may inform, never be quoted),
ambiguous (the span matches several passages — measured live on the Thai word
for "save"), and quote-not-found (`src/lib/answer/cite.ts`; 18 checks in
`npm run cite-checks`). Separately, Karant's *own* generated output, if
re-uploaded, is never quotable as evidence (migration `0061`,
`provenance-checks`, 16 behavioural checks).

**Show.** If an Ask happens in the room: point at a citation and say each one
resolved to a specific chunk or was removed.

**Do not claim.** Never say "the citations are always right" — the mechanism
guarantees a rendered citation *resolves to retrieved text*, not that the
sentence it supports is true. That distinction is CLAUDE.md's answer contract.

## O3. "How do I know the answer itself is right?"

**Honest answer.** We do not claim it is. What Karant guarantees is narrower
and checkable: **three states, never two** — Answered (verbatim Thai quote plus
a resolvable anchor), Silent (relevant documents are indexed and do not address
it), Absent (what would answer was never uploaded — Karant names the file).
The coverage gate runs **before** retrieval, because a system that searches
first will always find a reason to answer. Reporting absence of a clause as
absence of an obligation is named in the spec as the worst output the product
can produce.

**Show.** The refusal, if the demo permits a query the corpus cannot answer.
A refusal that names the missing file is the strongest 30 seconds available.

**Do not claim.** "The AI is right" in any form. CLAUDE.md's never-claim
table: correctness is a human judgement; Karant's claim is that every rendered
statement resolves to a file, or the missing file is named.

## O4. "Our clients are Thai government agencies. PDPA — where does the data live?"

**Honest answer.** In Supabase, region `ap-southeast-1` — **Singapore**. That
is a cross-border transfer under PDPA and we say so plainly: **we do not solve
Thai data residency today.** What exists today: hard per-tenant isolation in
the database itself (23/23 RLS invariants, run 2026-08-06,
`scripts/rls-test.mjs`), a per-org, human-chosen AI model with an append-only
audit of every change (migration `0006`), and a rule with a check behind it
that a provider adding sub-processors cannot be selected silently
(`provider-checks`). The residency question is known internally as a real
force (`docs/reports/li-body.html`, LI-5's neighbourhood) — and the honest
position is that the answer is a roadmap conversation, not a claim.

**Show.** Nothing in the walk shows this; answer it verbally and offer the
follow-up meeting.

**Do not claim.** No PDPA-compliance claim of any kind, and no "self-host it
in Thailand" improvisation — that exact idea is flagged internally as a
locally sensible decision that silently destroys a non-negotiable.

## O5. "Why not just use ChatGPT?"

**Honest answer.** A chat model answers; this is a runtime that also refuses,
prices, stops, and records. Concretely, four things a chat window does not
have: (1) the coverage gate that runs before retrieval and produces the
three-state contract; (2) tenancy in the database — RLS on every table, so
one client's corpus cannot leak into another's answer
(`search-isolation-checks`, migration `0032`); (3) human gates the machine
cannot open for itself (`run_gates`, migration `0047` — the only table whose
agent cage has no escape clause); (4) a ledger and a spend cap tested *as a
cap* (`spend-checks`). Plus the Thai-specific engineering a general tool does
not do: NFC-once normalisation, `Intl.Segmenter('th')`, Thai-numeral folding,
and a measured finding that trigram similarity scores ค่า ("cost") and ค้า
("trade") as identical — so it is never used for exact Thai matching.

**Show.** Step 5 is the answer performed: the walk stops at a gate and refuses
to continue until a person decides.

**Do not claim.** Never "better answers than ChatGPT" — no benchmark of that
comparison exists in this repo, and inventing one violates "Reviewed is not
runs".

## O6. "Who is liable for the generated code? Can we ship it to our client?"

**Honest answer.** Every generated document and completed run carries a banner,
pinned character-for-character by `npm run guards`
(`src/lib/ai/draft-banner.ts`). Where a build was run, the banner says who ran
it and asserts **no outcome** — because a run can be packaged at the rework
ceiling with a failing build, and any success wording would be false in the
flattering direction. Static reading of the output can say "this is wrong";
it can never say "this builds" (`src/lib/factory/buildability.ts`). Liability
and licence terms for the handed-over folder are a customer-agreement matter,
and today: **we do not solve this in the product** — it is a known open item.

**Show.** Step 7 — read the banner on the summary aloud, word for word.

**Do not claim.** "Ready for production", "it works", "all tests pass" — the
never-claim table in CLAUDE.md forbids each, with the prescribed substitutes.

## O7. "You're giving an AI agent access to our documents. What stops it going rogue?"

**Honest answer.** The cage is in the database, not the prompt. The agent
reaches Postgres through exactly one route (`src/lib/agent/session.ts`,
migration `0010`), under RLS policies that constrain it per table; `run_gates`
is the one table with **no** escape clause — no agent, under any claim, can
open a gate (`factory-checks` is behavioural: a real senior, junior, agent and
stranger try, rolled back every run). The MCP tool surface is read-only on
purpose: no tool may open a gate, and no prompt may ask for one
(`mcp/index.mjs`, asserted as a set by `mcp-checks`). The service-role key
that would bypass all of this is banned from `src/` and `mcp/` entirely.

**Show.** Step 5 again — the stop *is* the cage, visible. If the machine
stalls and raises an ask, that is designed behaviour (migration `0056`):
answer it on stage — "the machine asked for help instead of spinning" (F7/F12).

**Do not claim.** "The AI cannot make a mistake." The claim is narrower: it
cannot *act past a gate*, and that is enforced by Postgres, not by the model.

## O8. "Can another customer's data leak into our answers?"

**Honest answer.** 23 isolation invariants, 23/23 on 2026-08-06
(`scripts/rls-test.mjs`), tested destructively against a live database with
the policy layer actually engaged. Search is additionally asserted
single-client (migration `0032`, `search-isolation-checks`), and cross-corpus
contamination has its own suite (`contamination-checks`). RLS is the boundary;
every page is built as though the route check did not exist.

**Show.** Verbal. Offer the invariant list as a follow-up document.

**Do not claim.** "Unhackable" or "audited" — the invariants are our own
tests, run by us; no third-party audit exists. Say exactly that if pressed.

## O9. "Are we locked in?"

**Honest answer.** What a run hands over is an ordinary folder: deliverables
at the root, docs beside them, a composed README, packaged as a plain ZIP
(`src/lib/factory/v2-repo.ts`, `repo-checks` — 51 checks on that folder's
honesty). Your documents remain your documents. Machine access is
self-service and revocable per connection, with per-connection expiry
(migrations `0039`, `0054`). There is no proprietary format between you and
your own deliverables.

**Show.** Step 8 — the 17 downloadable files on the conversation view.

**Do not claim.** A one-click "export everything" migration story — none is
built. If asked, that is a "we do not solve this today, the artefacts are
plain files" answer.

## O10. "Does the generated code actually work?"

**Honest answer.** No claim is made that it does, and that is deliberate. The
deployed product has no execution environment; everything it produces is a
draft. Where a build *was* run, the banner names it and still asserts no
outcome — a build that exits 0 is not evidence the software is correct or
that the request was met. What Karant can honestly do is find defects by
reading: `buildability.ts` reads the files rather than asking the model, and
an empty finding list is not "this builds" (73 checks, canaried against a
real run that failed `next build` and another that built green yet rendered
unstyled).

**Show.** Step 7's banner, and step 3's obligations panel — obligations are
verbatim quotes from the request or they are dropped
(`src/lib/factory/v2-requirements.ts`).

**Do not claim.** Anything from the left column of CLAUDE.md's never-claim
tables. This objection is the one where over-eagerness costs the whole brand.

## O11. "Won't the human gates make it slow? Isn't the point automation?"

**Honest answer.** The gates are the product, not friction on it: Karant is
workflow-runtime infrastructure for **human-in-the-loop** workflow creation
(`CONTEXT.md`, identity statement). The machine does everything that does not
need judgement, prices it first, and stops precisely where a decision belongs
to a person — in the rehearsal, a stop held for 7 hours and the run resumed
cleanly. When a loop stalls, it raises its own ask rather than spinning
(migration `0056`). "Waiting on you" has one derived definition across both
machines (`src/lib/workflow/attention.ts`, 41 checks), so nothing waits
silently.

**Show.** Steps 5–6 are this answer, live. Let the stop sit in silence for a
beat before speaking.

**Do not claim.** Throughput or turnaround numbers — none are measured.

## O12. "Thai is hard for these models. How do we know the Thai handling is sound?"

**Honest answer.** By measurement, not confidence. NFC exactly once (NFKC is
forbidden because ำ has a compatibility decomposition that shifts every
following offset); segmentation via `Intl.Segmenter('th')` on both document
and query, because an unsegmented Thai sentence becomes one lexeme and ranks 0
silently; Thai numerals folded on both sides; the tone-mark trigram collision
measured at similarity 1.0. And a quotation is **never translated** — a
translated quote could not be matched against the file, and `cite.ts` would
drop it. Suites: `thai-checks`, `ingest-checks` (91), `corpus-checks` against
the live indexed corpus.

**Show.** Any verbatim Thai quote with its anchor during the walk.

**Do not claim.** OCR accuracy percentages — the bake-off protocol exists in
`PHASE-1.md` §1 but no final CER number belongs in a client's ear without its
provenance attached.

## O13. "Which AI model is this? What if the vendor changes something?"

**Honest answer.** Model choice is per-organisation, per-component, made by a
person with permission to make it, and every change lands in an append-only
audit (migration `0006`, `src/lib/ai/catalogue.ts`). A provider that adds
sub-processors cannot be selected silently (`provider-checks`). Vendor
failure is designed for: a vendor 402 presents as a station refusal, not a
silent wrong answer — and the abort line for this demo is itself the honest
version of that story.

**Show.** The admin AI-settings surface, only if asked and time allows.

**Do not claim.** Model-quality comparisons; the one open captioning
model-choice question is explicitly unsettled in `PHASE-1.md` §1.

## O14. "What happens when it fails mid-run?"

**Honest answer.** It fails out loud. A refusal is a visible station state; a
stalled loop raises an ask; a run that hits the rework ceiling is packaged
*with* a failing build and a banner that says so rather than a success it
did not earn. Drain and resume have their own suite (`drain-resume-checks`),
and the rehearsal chain survived a 7-hour human pause. The demo itself
carries an abort line to a kept, finished, honestly-labelled fixture — which
is this answer in operational form.

**Show.** If anything breaks on stage, the abort to the fixture tab is not an
embarrassment; narrate it as the failure story working.

**Do not claim.** "It never fails." The claim is: it does not fail silently,
and PostgREST's silent-zero-rows failure mode is specifically checked for
(CLAUDE.md; `factory-checks` counts `rowCount`, not absence of error).

---

## The one-line spine

If only one sentence survives the meeting, it should be: **every answer
resolves to a page, clause or cell in a real file — or names the file that is
missing — and the machine cannot open its own gates.** Both halves are
enforced in the database and checked by suites named above; neither is a
promise about the model.
