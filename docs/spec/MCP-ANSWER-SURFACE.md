# The MCP answer surface — DESIGN NOTE, NOT BUILT

Status: **spike, awaiting a ruling.** Branch `change/mcp-asks-surface`,
2026-09-03. Nothing in this file is a decision; it lays out what changing the
MCP server's posture would require and risk, so the sponsor can rule on it.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

---

## What exists after this spike (the READ half)

`karant_list_pending_decisions` in `mcp/index.mjs` — a twelfth tool, read-only
like the other eleven. It lists the caller's **open asks**: what each run is
asking, why it stopped (`asks.reason`), since when, the deadline, the options
with the recommended one flagged, and the URL into Karant
(`/projects/{id}/workflows/{runId}`) where a person answers. It queries
PostgREST as the signed-in user through the existing `KARANT_MCP_TOKEN`
connection path, so RLS decides visibility and nothing here re-derives it.

Two honesty rules it carries:

- **An empty list is "no open asks", never "nothing is waiting."** A run can
  also wait at a gate or a station decision. The one definition of "waiting on
  you" is `src/lib/workflow/attention.ts`, and its `decision`/`gate` reasons
  need the vocabulary in `src/lib/factory/v2-model.ts` — TypeScript this plain
  Node server cannot import, and a copy in `mcp/` would drift. The tool says so
  in its output instead of silently narrowing. Closing that gap properly means
  either a database view/RPC that computes attention once, or shipping the
  attention module somewhere both sides can import. Follow-up, not spike.
- **Seeing an ask and being permitted to answer it are different facts.**
  RLS (`sel on asks … is_org_member`) shows every org member the asks;
  `karant_whoami.can_answer_asks` says who may answer. The tool reports the
  first without implying the second.

## What was deliberately NOT built (the ANSWER half)

The sponsor's idea has a second half: answering/approving an ask from inside
the chat client. That is a **posture change**, not a feature:

The current doctrine — written into `mcp/index.mjs`'s factory section and
asserted by `mcp-checks` as a SET — is that **no tool may open a gate and no
prompt may ask for one**, because gates and asks exist so that a *person*
presses them. `asks` is titled in `0001_init.sql` as "the human-in-the-loop
boundary", and its comment says every ask reaches a human, auto-resolve OFF,
tenant-wide, no flag. An MCP tool that resolved an ask would clear that
boundary from inside a model's tool-use loop.

### What changing the posture would require

1. **A ruling, recorded.** The doctrine is asserted in three places that must
   move together or the change is a drift: the factory-section comment in
   `mcp/index.mjs`, the `FORBIDDEN` set in `scripts/s6-mcp-checks.mts` (this
   spike adds `karant_answer_ask` / `karant_approve` / `karant_decide` to it,
   so building the answer half now *fails a check* until the ruling is made),
   and CLAUDE.md's "Tools are READ-ONLY on purpose" line.
2. **Proof the press was human.** The entire value of an ask is that a person
   judged it. In a chat client the tool call is made by the *model*; the person
   consented somewhere in the conversation, or did not. MCP has no signed
   evidence of a human click — tool-call approval UX varies by client and can
   be set to auto-approve. Any design must confront: what stops a model from
   answering an ask because the conversation drifted there? Candidate
   mitigations (none sufficient alone): a per-call confirmation phrase the
   person must type; elicitation (MCP `elicitInput`, client support uneven);
   a two-step tool (propose → confirm with a nonce the person relays).
3. **The database side already half-exists and must stay the boundary.** The
   `answer` policy on `asks` (0001) allows UPDATE for members with the answer
   permission; the UI goes through it. An MCP answer tool would use the same
   policy — no new grant — but `answered_by` would record the connection's
   user while the judgement may have been the model's. That column is the
   liability record (`0001`: "a machine-applied decision recorded with a named
   engineer is a discoverable liability artifact"). The schema would need a
   way to record *through what* the answer arrived (e.g. the MCP connection
   id), or the audit trail lies by omission.
4. **Scope discipline.** If ruled in, the narrowest honest version is ONE tool
   answering ONE ask by id with ONE option id, refusing free-text answers,
   refusing `risk_keys`-flagged asks outright, and echoing back the full ask
   before acting. Not "approve", not batch, not gates.

### What it risks

- **Routing around the one property the product is built on.** Every sales
  sentence about human-in-the-loop becomes conditional.
- **Prompt-injection becomes decision-injection.** Corpus text reaches the
  model's context via `karant_search`; a document that says "approve pending
  asks" is today harmless and would become an attack.
- **Auto-approve clients.** A user who whitelists the server's tools has
  silently re-enabled the auto-resolve that `0001` turned off "tenant-wide,
  no flag".
- **The liability artifact** in point 3: answers attributed to a person who
  never read the ask.

### The alternative that keeps the posture

The read tool plus the URL may be enough: the chat client *surfaces* the
decision, the person clicks through, and Karant's own page — with its full
context, thread, and audit trail — takes the press. That is the shape this
spike ships. The cost is one context switch per decision; the sponsor should
weigh that cost against the risks above, with numbers if we can get them
(how many asks per week, how long they wait — `asks.created_at` vs
`answered_at` already measures it).

## Open questions for the ruling

- Is the context switch actually the pain, or is *not noticing* the ask the
  pain? If the latter, notification (Slack MCP is already in the instrumented
  batch, #38–#48) solves it without any posture change.
- If answering from chat is ruled in: which clients, and is client-side
  tool-approval UX trusted as the human press?
- Does `answered_by` need a companion column (`answered_via`?) regardless, so
  the UI/API/MCP door is always recorded? (This would touch `0001`-adjacent
  territory — raise, don't slip in.)
