# Scouting: agent behaviour, interfaces & knowledge work — 2026-09-17

Four conference talks, read in full, scouted as one cluster against the
Telegram seat's CSW cards, the intent contract (sound + complete), the
`asks`/`attention.ts` HITL machinery, never-claim-completion doctrine, and
the product (typed extraction over Thai gov delivery docs, RLS-scoped,
Answered/Silent/Absent).

Sources (on disk, full transcripts read): `Zd5b40Jbp_k.txt` "Act, Confirm, or
Stop?" (voice AI, ex-Alexa/Roku) · `waI44NP1abk.txt` "Rebuilding the web for
agents", Liad Yosef (MCP Apps co-creator, Aura co-founder) ·
`O84lhGc1OOI.txt` "Design them as Knowledge Agents", Ben Clavier (Mixedbread)
· `_gvamfT8H-w.txt` "Your Agreements Are a Database You Can't Query", Hiral
Shah (Docusign) + Sean (NVIDIA).

## 1. Per-talk mechanics

**Act, Confirm, or Stop**
- Two independent knobs: **accuracy** vs. **system decision** — "keeping the
  accuracy exactly the same ... what could we do in conditions of
  uncertainty to improve user satisfaction."
- Confidence score `c∈[0,1]` per hypothesis. A guessed threshold (65%) beats
  nothing but is provably suboptimal; the true optimum (43%, worked example)
  only comes from minimizing a cost function, "OUCH" — bad-outcome counts
  × unit cost (seconds back to success), unequal: wrong-act(10) ≫
  confirm-no(6) ≫ stop(4) ≫ confirm-yes(2) in their numbers.
- Third behaviour **Confirm** splits the space via two thresholds `t1<t2`:
  Stop/Confirm/Act, jointly optimized → 2.1 → 1.27 cost/turn, ~40% cut with
  zero accuracy gain.
- Unit costs are modality- and irreversibility-dependent — "if the robot
  throws your watch out with the trash, it's a lot worse than playing the
  wrong song." Generalized on purpose beyond voice.

**Rebuilding the web for agents (MCP Apps)**
- MCP Apps lets a server push UI chunks into a chat so a provider keeps
  brand/UI instead of being "reduced to a database or just text." Predicts
  a "nearly headless web": most traffic agent-to-backend, UI kept only for
  genuine last-mile human choices.
- CLAIM/unverified (Aura's own benchmark): ~50% of sites publish `llms.txt`,
  but agents almost never use it unless docs point at it directly.
  Competing discovery mechanisms named, none settled: `ai-catalog.json`
  (Anthropic/OpenAI/Google/MCP/A2A), "agentic resource discovery" (ARD),
  closed per-vendor registries, a central MCP registry (governance
  unresolved). "Agent ready" also needs identity/auth and headless payment.
- CLAIM, one anecdote: their own team's Claude Code picked PostHog over an
  established Mixpanel relationship because "PostHog has better MCP and
  API" — brand loyalty erodes when the agent chooses the vendor.

**Knowledge agents vs. coding agents**
- Coding agents work because code has durable, grep-able cues (identifiers,
  paths) and explicit tasks. Knowledge work has neither: "if I receive 30
  days ... deadline? grace period? retention rule?" — meaning is contextual.
  Tool-improvement and org specialization are one self-optimizing loop: a
  tool decides whether a task is cheap enough to be *worth doing at all*.
- BrowseComp+ (200k docs): unoptimized BM25 ≈60% ("useless"), optimized
  BM25 70–80%, best hybrid 98% — with 90.2% reached at 20% fewer tool calls
  than baseline ("20% free cash").
- MMQA (HuggingFace/Snowflake, PDF+OCR): BM25 and Gemini 3 hit the **same
  ceiling as a human** given unlimited search — the retrieval surface, not
  the model, is the bottleneck.
- Mixedbread's fix: orchestrator decomposes the query, dispatches searcher
  sub-agents, each returns a memo, orchestrator answers from memos alone
  → +3.5 accuracy points; "oracle gap" shrank ~10pts → ~6pts, a 40% cut
  from decomposition, not a better retriever. Analogy: law-firm partner
  decomposes an open problem, assistants research and memo back, partner
  synthesizes — vs. a coding agent handed an already-decomposed ticket.

**Your agreements are a database you can't query (Docusign/NVIDIA)**
- Framing near-identical to Karant's own pitch. CLAIM (unnamed Deloitte
  study, unverified): "$2 trillion ... no one capitalizes." CLAIM (vendor
  self-report): 1.9M customers, ~1M agreements/day.
- Extraction target = **"vital terms"**: pricing tiers, SKUs, SLAs, rate
  cards — table-shaped. Stated failure of generic VLM/OCR: reads line by
  line, breaks merged cells. Nemotron Parse (their fix): small (~850–900M
  param) purpose-built VLM, "not a generator ... more of an extractor,"
  single-shot page→structured layout+table. CLAIM (vendor benchmark,
  unverified): 20x faster table extraction than compared open-source models.
- Proprietary "agreement data model" is **hierarchical** — "one agreement
  governs the other" — and structures both one agreement and the whole org
  corpus; output is structured fields, CSV, API, not prose. Two-speed:
  heavy upfront batch OCR+parse for the queryable corpus vs. a separate
  low-latency single-contract Q&A path.
- Roadmap admittedly unfinished: retrieval (find the doc) is the *next*
  initiative after extraction (find info within a doc) — cross-corpus
  search over millions of agreements is not yet solved on their side.

## 2. Act/Confirm/Stop mapped onto our card surface

Their procedure: **given a confidence score for a hypothesized action,
choose Stop/Confirm/Act by two thresholds minimizing a modality-specific,
outcome-weighted cost — never a guessed number.**

- **We have no first-class Stop.** Card options ≈ Confirm, Approve ≈ Act,
  but our nearest Stop analogue is "Park" (defers) or "Discuss" (clarify, a
  different intent than "should not have hypothesized"). Neither is
  confidence-gated, and no confidence score drives what a card offers at
  all — cards render uniformly. This is where their talk calls ours
  under-specified: a duplicate-tap made unrepresentable is a **soundness**
  fix, but says nothing about **completeness** — whether a low-confidence
  hypothesis should ever reach card form as an Approve-able action.
- **Our costs are not measured, let alone unequal.** No unit-cost table
  exists anywhere in `preferences/telegram-interface.md`'s 21 rules.
  Reversibility should set it: an Approve opening a `run_gate` (0047 —
  "no escape clause," irreversible, spends money) is their highest-cost
  wrong-act; a Park is nearly free. Unpriced today. Drive-mode (done→next)
  is their unattended Act branch — the right place for a confidence gate,
  currently none visible; their finding (guessed threshold provably worse
  than optimized) argues against picking any auto-advance rule by feel.
- **Modality favours us**: a tappable card is already near their cheapest
  Confirm case (2s) — our threshold should default toward Confirm more
  readily than a voice product would, not toward silent Act. What their
  framework doesn't touch: **soundness**. It assumes a scored hypothesis
  already exists; it has nothing for an input expressing no accounted-for
  intent at all. That half of the intent contract is ours alone to hold up.

## 3. Docusign → Karant's actual product

"Agreements are a database you can't query" is close enough to Karant's own
framing that the gap is worth naming.

What they do that we don't: **table extraction as a named, separately-
modeled problem** (nothing named handles a merged-cell SLA/rate-card table
the way Nemotron Parse targets it — common in Thai procurement annexes;
**UNVERIFIED**, `src/lib/ingest/` not read here, a question for the
extraction owner, not a finding); **a hierarchical agreement model** —
"one agreement governs the other" — where Karant's typed tables are
per-document with no named relation for a change order amending a TOR, or
an addendum superseding a clause (สัญญาหลัก + บันทึกข้อตกลงเพิ่มเติม is
exactly this shape); and **a cross-corpus query surface** (CSV/API export
across the whole agreement set), where Karant's answer contract is
single-question, single-project.

Concretely transferable: a **"vital terms" extraction checklist**
(pricing/SKU/SLA/rate-card) as a projection over existing typed tables —
cheap, WORTH STEALING, not a new store; the **hierarchical-agreement idea
as a schema question** — does a typed document need a
`supersedes`/`governed_by` edge? A real gap to raise, not a feature to
copy. The two-speed batch-vs-Q&A split is already our shape (ingest vs.
`answer.ts`'s gate→retrieve→generate→validate) — nothing to steal there.

## 4. MCP Apps / agentic web → our MCP server covenant

Our MCP server: 11 read-only tools + 6 prompts; no tool may open a gate, no
prompt may ask for one. MCP Apps is orthogonal, not a threat: it is a **UI-rendering** extension
(push a visual component into chat), not a new capability class — a tool
rendering a richer `find_precedent` result stays read-only whether it
returns JSON or a card, since the covenant governs what a tool may *cause*,
not how it displays. It does **extend** what read-only can mean: a citation
card (clause, anchor, quoted Thai text) rendered inline is closer to
"resolves to a page, clause or cell" than a text blob — WORTH STEALING as a
UI upgrade. The `llms.txt` published-but-unused finding cautions against
investing in a discovery file for `mcp/` beyond a registry listing —
CLAUDE.md already flags `@karant/mcp` as never published; an
`ai-catalog.json`-shaped manifest, if/when published privately, may matter
more than prose. The vendor-loyalty anecdote (agent picks PostHog for MCP
quality) is a reason to keep our 11 tools/6 prompts well-typed — an agent
decides mid-task whether to reach for them at all.

## 5. Verdicts

- **ALREADY DO**: two-speed batch/interactive split; read-only MCP covenant
  already separates capability from rendering; per-project RLS is stronger
  tenant isolation than anything named in the Docusign talk.
- **WORTH STEALING**: vital-terms checklist as a projection; MCP Apps
  citation rendering; orchestrator/searcher decomposition for future
  multi-document synthesis, framed as a projection over existing chunks,
  never a second retrieval store.
- **DELIBERATELY REJECT**: a scalar cost function silently auto-tuning
  Approve/Park thresholds with no written unit-cost table — same failure
  class as `runs.workflow_row` with no prose behind it. Any threshold must
  be written down.
- **RENT**: Nemotron Parse (or equivalent) for table-heavy Thai annexes, if
  extraction quality is ever measured and found wanting — matches the
  cost-gate doctrine of buying rather than re-deriving.

## 6. Top 5, ranked by value-per-effort

1. **Confidence-gated Stop lane on the card surface.** File:
   `preferences/telegram-interface.md` + card generation. A card below a
   written confidence threshold renders as Stop, not Approve-able. EXP:
   label 20 recent cards' outcomes good/bad by hand; check whether one
   threshold separates the bad Approves — falsifiable if none exists.
2. **Write down unit costs for Approve/Park/Discuss/Stop**, keyed to
   whether the action opens a `run_gate`. File: new doc under
   `docs/record/`, referenced from `engine.ts`. EXP: do gate-opening
   Approves get reversed/corrected more often than Parks? If not, the
   irreversibility-raises-cost claim doesn't transfer as-is.
3. **Add a `supersedes`/`governed_by` relation between typed documents.**
   File: migration after `0082`. EXP: pull 10 Thai contracts with known
   addenda; check whether the coverage gate already answers correctly when
   the clause is in the addendum — falsifiable if it already resolves.
4. **Render `find_precedent` results as MCP Apps UI.** File:
   `mcp/index.mjs`. EXP: ship behind a flag to one client, compare
   click-through/correction on cited anchors vs. text-only — falsifiable if
   no measurable improvement.
5. **Name a "vital terms" extraction checklist** (pricing/SKU/SLA/rate-card)
   as a projection. File: `src/lib/factory/v2-requirements.ts`. EXP: run
   against 5 Thai TORs with rate-card annexes, check citable/completeness
   vs. a hand-read baseline — falsifiable if recall is already equal.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
