# Scouting: memory systems, motion-graphics skill, DuckDB — 2026-09-17

Three transcripts. Primary weight on `5ZGyKWjQDr0` (Shlok Khemani, "Lessons
from Studying Every Memory System," AI Engineer). `Ce1Ym1HGyBA` (GPT6 Astra
motion-graphics skill) and `KJao6oq9MKM` (DuckDB) judged on their own merits.

Already scouted today: `scouting-aie-talks-2026-0917.md` covers Kay Malcolm's
(Oracle) five-memory-type taxonomy and the Oracle Agent Memory SDK rejection
("if you don't own your harness, you don't own your memory") — that line
recurs almost verbatim in Khemani's talk ("memory cannot be outsourced").
**CONFIRMS**, independently, from a different domain (consumer personalization
vs. enterprise harness). Not rehashed further below except where new detail.

## 1. Khemani's taxonomy and findings

Domain is narrower than "memory" generally: consumer chat personalization
(ChatGPT, Claude, Gemini), not RAG-over-documents or engineering-agent memory.
Three-year history, reverse-engineered by prompting the products directly
(jailbreak-adjacent methodology — treat specifics as CLAIM, the trend as
solid):

- **ChatGPT v1 (Feb 2024)**: explicit fact list, user-triggered/visible/
  deletable. Failure: memory-management burden fell on the user, and facts
  went **stale with no correction mechanism** — "going to Bengaluru" outlived
  the trip with no way for the system to know it had lapsed.
- **ChatGPT v2 (Apr 2025)**: synthesized "running profile," ~4,000 tokens, 16
  sections, rewritten every few days, dense/keyword-packed, **not shown to
  the user**. Staleness persisted at a different layer: asserted Khemani'd
  been to both Thailand and Turkey in 2025 because two conversations
  *discussed* both as options — synthesis kept the discussion trace, not the
  resolved fact.
- **Claude v1 (pre-Sept 2025)**: no profile — two tools only (search past
  conversations by topic; by time range), fully retrieval-on-demand.
- **Claude v2 (Sept 2025–present)**: adds a running profile, user-visible,
  ~1,000 tokens (vs ChatGPT's 4,000), complete sentences (not keyword-dense),
  24h refresh, and **user-editable with resynthesis on edit** — an explicit
  correction path ChatGPT v1/v2 lacked.
- **Convergence, 2026**: both now run profile + on-demand conversation
  search; ChatGPT deprecated its v1 fact list for a partially visible
  LLM-summarized profile.

**Three stated lessons** (evidence grade noted):
1. "Memory cannot be outsourced" — RAG-over-chunked-conversations was the
   obvious 2023 guess and none of four independent teams converged on it.
   CLAIM by survey, not benchmark; the pattern is the evidence.
2. "Memory is a function of compute" — profile length trades against update
   frequency under a fixed budget (ChatGPT: long profile, sparse updates;
   Claude: short profile, frequent updates). Observed trade-off, not measured
   cost figures.
3. Context fragmentation is a **product** problem: his Thailand/Turkey
   conflict was resolvable in principle (email had the booking) but the
   product never reasons across sources or **flags the conflict** — it picks
   one and states it with false confidence.

## 2. Scored against our architecture

**What we already implement, under a different name:**
- Claude v1's pure retrieval-on-demand (no cached profile, model queries the
  log directly) is structurally our posture: no derived "profile" is treated
  as ground truth — `search_chunks`/`find_precedent` query the record live,
  and working state is *rebuilt from the record at boot*, never cached as
  authoritative. Where we differ: our "profile" equivalent — `CONTEXT.md`,
  `PHASE-1.md`, the glossary/ratchet — is **human-written**, not auto-
  synthesized, which sidesteps the whole staleness failure mode by construction
  (a person edits it, there's no "dreaming" pass to drift).
- Claude v2's resynthesis-on-edit is functionally our append-only-record +
  projection law: an edit is a new event, the projection (profile / UI /
  working state) is rebuilt, never hand-patched in place.

**Where his evidence bears on something we deliberately rejected:**
Nothing here weakens the Zep/Graphiti/Oracle-SDK rejection — if anything it
reinforces it twice over from an unrelated lineage. No graph-memory, semantic-
layer, or vector-RAG success case appears in this talk at all; RAG is named
only as the approach *nobody* converged on.

**Where we are genuinely exposed, argued honestly:**
The ChatGPT v2 staleness bug (Thailand *and* Turkey, both asserted) is exactly
the failure our bitemporal design (claimed time vs. landed time) is built to
prevent **for backdated/late-arriving claims** — but Khemani's bug is a
different shape: it's not a late arrival, it's a **synthesis that kept a
superseded possibility as if it were the resolved fact**. Our `facts`/`dirty`
command (justification graph, beliefs citing superseded facts) is the closer
analog, and it is explicitly unfinished — "Record + prose docs NOT yet
projected — reported absent, never clean" per its own script header. That's
the honest exposure: the mechanism that would catch a Khemani-style stale
synthesis in our own system (a project brief citing a superseded decision as
still current) is the one piece of `npm run facts` not yet wired to the
record/prose layer. Not a new problem — a second, independent line of
evidence that the same gap is worth closing before an agent's synthesized
brief drifts the way ChatGPT's profile did.

## 3. Motion-graphics skill (`Ce1Ym1HGyBA`)

Registrable potential: client-facing demo/explainer video (sprint-completion
reels, product explainers) via a refined `/animate`-style skill (transcribe →
Hyperframes HTML-to-video → design-system reference file). **Evidence grade:
pure demo, zero measurement** — no A/B, no client data; GitHub-star counts
cited belong to *other* tools in the stack, not this technique. Doctrine
risk: the pitch is "iterate feedback into the skill file until it looks less
generic" — the same shape as CLAUDE.md's "library set up by a CLI arrives
half-built, and it builds green" lesson: a skill that looks refined because
someone stopped noticing the defaults. Falsifiable exercise if pursued: build
it, generate one deliverable, blind-grade against a designer-made reference —
not against the tool's own prior output.

## 4. DuckDB (`KJao6oq9MKM`)

**Nothing actionable.** Correctly summarized (columnar/OLAP, in-process,
queries Parquet/CSV/S3 directly, out-of-core execution) but it's an embedded,
single-process, no-RLS analytical engine — the opposite shape from
everything CLAUDE.md's Non-negotiables section mandates (PostgREST-as-signed-
in-user, RLS as the boundary, no direct `pg` client in the app path). The one
place it could ever apply — offline analytics over an already-exported,
already-tenant-scoped dataset with no live RLS requirement — has not come up
and isn't implied by anything in this talk. Filed as considered, not adopted.

## 5. Top items (fewer than 3, honestly)

1. **Close the `facts`/`dirty` prose-projection gap** — `scripts/facts.mjs`
   (or its config). Khemani's staleness bugs are a second independent case
   for finishing what the script header already flags as absent. EXP-candidate:
   plant a project brief that cites a decision later superseded in the record,
   run `npm run facts` + `facts dirty`, and check whether it surfaces — today
   it will not, because record/prose isn't projected yet; the exercise is
   falsifiable pass/fail against that one planted case.
2. Motion-graphics skill: **not** a top-3 item on its own evidence (demo-only,
   no client-facing use case queued) — noted as registered potential only, per
   the anti-redundancy instruction not to over-weight a capability-spotting
   video.

No DuckDB item; no additional memory-taxonomy item beyond the one above — the
Oracle-SDK rejection is already logged in `scouting-aie-talks-2026-0917.md`
and this talk only strengthens it.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
