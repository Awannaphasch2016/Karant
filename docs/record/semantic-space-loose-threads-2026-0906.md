# Semantic-space loose threads — transcript reconnaissance, 2026-09-06

Mined from the raw session transcripts under
`~/.claude/projects/-workspaces-karant/*.jsonl` (chiefly the two largest recent
sessions, `d797e007` 75MB and `eaefc8de` 57MB), hunting for vocabulary /
glossary / framing threads that were started, offered, or parked but never
finished — and that are **not** already in `docs/record/gaps.jsonl` and **not**
already an entry in `CONTEXT.md`.

This is a *surface* pass only. Nothing here was minted, no gap was captured,
`CONTEXT.md` was not touched. Each item below is a pointer plus the one decision
or action it still needs. A companion analysis mines `gaps.jsonl`; this one
deliberately covers only what never reached a gap.

Dedup method: for every candidate, `grep -aic` the term against both
`CONTEXT.md` and `gaps.jsonl`. "Uncaptured" = zero hits in both. "Partially
captured" = named only as a tie/aside inside another entry, never in its own
right.

---

## Uncaptured — a genuine open naming/decision with no home

### 1. **Wind Tunnel** — a mint offered, leaned-toward, never rung
- **Where:** `d797e007`, ~2026-08-30. Anak: *"I like 'Wind tunnel' idea because
  I can conceptually adjust wind tunnel and feel the effects… if I turn it on,
  Karant starts to feel."* Agent: *"Your 'I like it' reads as a ratifying lean —
  so: say 'mint it' and Wind Tunnel enters `CONTEXT.md` properly (definition, the
  dials as `_Realization_`, the feel-departure, the scale-model caution, tonight
  as founding instance)."*
- **Status:** UNCAPTURED. `wind tunnel` = 0 in `CONTEXT.md`, 0 in `gaps.jsonl`.
  The borrow (racing — felt instability → measured aerodynamics; "operable
  metaphor / control panel"; the Reynolds-number "scale-model results don't
  transfer" caution as its `_Where we depart_`) was fully worked out in the
  transcript but the `mint it` word never landed and no entry exists.
- **Needs:** a station-8 decision — mint *Wind Tunnel* with the worked-out
  markers, or record an explicit park so the ratifying lean doesn't evaporate.

### 2. **Concurrency mint list — five terms prepared, the sitting never held**
- **Where:** `docs/record/concurrency-vocabulary-2026-0902.md`, "Proposed mint
  list (for the sitting — 5 terms, tradition lines ready)":
  **Landing validation**, **Clash** (write-set clash), **Write skew**,
  **Semantic reconciliation**, **First-lander burden** — each with its
  `_Tradition_` quote and `_Where we depart_` already drafted (Kung & Robinson,
  Eswaran, Berenson, Dynamo).
- **Status:** UNCAPTURED. None of the five is in `CONTEXT.md`; none is in
  `gaps.jsonl`. The file itself is a dated *record* (the source material), but
  the pending mint decision it exists to feed is tracked nowhere — so it can
  empty from memory silently.
- **Needs:** the station-8 sitting to rule which of the five to mint and under
  what words (the file explicitly reserves that to the sponsor), or a gap that
  keeps the pending sitting on a queue.

### 3. **The analogy register's missing AI-draft banner — FILL or RULE**
- **Where:** `d797e007` cockpit artifact, decision item ④: *"the analogy
  register's missing AI-draft banner — the agent argued the banner's 'cannot
  execute code' is false over a page of grep counts it ran"* — marked human-gated
  (FILL or RULE), left open.
- **Status:** UNCAPTURED as its own item. `docs/record/analogy-register.md`
  carries no banner; the only `banner`+`register` hit in `gaps.jsonl` is an
  unrelated "AI-draft banner = duties of agenthood" aside.
- **Needs:** a ruling — either add a banner variant honest about the grep counts
  the register ran, or write the rule that a measurement record like the register
  asserts no execution claim and needs none.

### 4. **"Comfort pace"** — a working term used on surfaces, never sat
- **Where:** `d797e007`, ~2026-08-30 onward. Recurs as a cockpit decision item
  (① "comfort pace") and as a computed column ("push ratios… computed at comfort
  pace") — the un-pushed, unhurried work pace against which "push ×1.14 / ×1.91"
  is measured.
- **Status:** UNCAPTURED (`comfort pace` = 0/0). Low confidence it was *intended*
  as vocabulary rather than a throwaway phrase — mark **verify**.
- **Needs:** decide whether "comfort pace" is a real term (it pairs against
  push/slack and appears on shared surfaces) or a one-off; if real, it owes a
  glossary decision.

---

## Partially captured — named only as an aside, never in its own right

### 5. **"DSL-simplifies-semantic-space"** — a recurring frame, never its own object
- **Where:** `eaefc8de` / `d797e007`: *"Here's the meta-point worth naming,
  because you keep arriving at it from different doors: DSL-simplifies-
  semantic-space… one-door, deep modules…"*
- **Status:** PARTIALLY CAPTURED. The phrase exists in `gaps.jsonl` **only** as a
  "Ties:" line inside `g-20260904-c60a41` (the DSL-as-reification-engine gap),
  never as a captured concept of its own — despite being flagged explicitly as
  the thing Anak "keeps arriving at from different doors."
- **Needs:** either fold it explicitly into the reification-engine entry as the
  named principle, or give it its own capture; a recurring frame with no home is
  the evaporation-prone class the transcript itself warns about.

### 6. **Racing domain's first `_Tradition_` line — owed, still unpaid**
- **Where:** `gaps.jsonl` `g-20260901-b777ac` (RACE VOCABULARY) records that
  minting the race terms "should also pay that domain its first `_Tradition_`
  line — the analogy register flagged racing as most-extended-least-examined."
- **Status:** PARTIALLY CAPTURED. The *obligation* is captured; the *payment*
  never happened — every racing entry in `CONTEXT.md` (lines 340, 382, 397, 409,
  423…) carries `_Provenance_: borrowed/extended (racing)` but **no** racing
  entry carries a `_Tradition_` line. The most-used domain is still the least-
  examined, exactly as flagged.
- **Needs:** one `_Tradition_` line for the racing domain at the next vocabulary
  sitting (the register's own strain measurement makes this the highest-leverage
  single line).

---

## Verify — likely a deliberate non-item, flagged for completeness

### 7. **Sweep as a named workflow shape ("validation and removal")**
- **Where:** subagent report inside `eaefc8de`: *"it is a walk, and it produces a
  report. That is sweep's shape exactly… Why this is worth naming now. Sweep's
  four queued jobs are all validation and removal — edge GC, the timeline audit,
  stale participation…"*
- **Status:** ambiguous. `glory sweep` and work-graph's `sweep` mode both exist
  in `CONTEXT.md`; this proposes naming a *third* sense — the validation-and-
  removal workflow shape — which risks the very collision the `_Avoid_` on `sweep`
  guards. Not in `gaps.jsonl` as a distinct shape.
- **Needs:** decide whether the four-jobs "sweep shape" is a nameable workflow
  distinct from the two existing `sweep` senses, or is already covered.

### 8. **The "second unnamed substrate" (the shared-view / `render.md` store)**
- **Where:** `eaefc8de`: *"there is a second unnamed substrate here, with no seam
  and no migration triggers… My honest recommendation: leave it, and I
  over-offered it."*
- **Status:** VERIFY. Structural more than vocabulary; the agent named it "the
  second unnamed substrate" and then recommended leaving it — so this may be a
  settled no-op rather than a loose thread. Not in `gaps.jsonl`.
- **Needs:** confirm the leave-it recommendation was ratified (then this closes),
  or the substrate seam is a real captured gap.

---

## Notes on what was checked and found already captured (not loose)

To make the dedup auditable, these adjacent threads were confirmed **already
home** and are deliberately excluded:

- **Watch** (state+baseline+diff+notify meta-object) — `CONTEXT.md` line 433,
  gap `g-20260904-9d93da`.
- **Authorizer** (meta-object) — `CONTEXT.md` line 449, gap `g-20260904-…`.
- **Channel** (composition of watch∘authorizer∘adapter) — gap `g-20260904-37e66b`
  (not yet a `CONTEXT.md` entry, but captured).
- **White hacker / White hat (Karant Vibes)** — gap `g-20260905-83cdf9`.
- **Cybersecurity/hacking as a source domain** — gap `g-20260905-c824a9`.
- **Merge type** — `CONTEXT.md` line 560 (formal entry).
- **Venue / Room / Crib** family — extensively in `gaps.jsonl`.
- **Reach-out protocol**, **guard binding**, **recon-pull types**,
  **agenthood-as-legal-personhood**, **the DSL-as-reification-engine**,
  **scope-relativity / F-011 promotion**, **maturity-ladder**, **FLAG vs tick**,
  **intelligent unit**, **naturalised / false friend / stance / substrate
  algebra / out-of-band / priming** — all captured in `CONTEXT.md` and/or
  `gaps.jsonl`.

---

*A working note by the age test: a dated reconnaissance reading of transcripts,
true as of 2026-09-06. What would make it untrue is a mint or gap landing for one
of these threads — at which point that row should be struck, not the file
rewritten. No vocabulary was minted and no gap was captured in producing it.*
