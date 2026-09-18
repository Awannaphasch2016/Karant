# Scouting: taste, design & deliverable production — 2026-09-17

Five transcripts read as one cluster, from `/tmp/claude-1000/-workspaces-karant/transcripts/` (local scratch, not committed — sourced below by video id). Claims are **SOURCE** (quoted/paraphrased from the talk) or **CLAIM** (vendor's own unverified assertion). Nothing here has been run against Karant's code or data.

---

## 1. "Training Taste" — Thais Castello Branco, Taste Labs (`sDMGWK4wZ_w`)

- Works two ways: with frontier labs on eval/post-training data for design quality, and at the "app layer" helping agents produce better output without touching the model. **SOURCE**
- Slop taxonomy, three parts: **repetition**, **lack of fit** (a pet-shop site and a finance-firm site converge on the same look — no adaptation to context), **low intent** (thin prompting, no intent-interpretation step). **SOURCE**
- Analyzed **2M websites** over ~10 years plus synthetic AI sites: the web was homogenizing pre-AI; AI accelerated it and made convergence context-independent. **SOURCE**
- Method: **"probes"** — small trained classifiers ("baby classifiers") for individual near-objective features (palette, contrast, alignment, layout), combined into a slop score. **CLAIM**: outperformed LLM-as-judge at spotting slop — no methodology or numbers shown.
- Two products: a **"creativity API"** (pushes generation out-of-distribution against known category norms, not via temperature) and a **"brand API"** (extracts an existing brand into structured components an agent can follow *and a human can audit against*) — beta, design partners only.
- Doctrine: "judgment" (her preferred word over taste) gets *expensive* as generation cost drops, and has to be solved at **inference time**, not only via better base models. **SOURCE**

**Not in this talk** (checked for, absent): no pairwise-preference protocol, no fine-tuning recipe, no human-human inter-rater agreement step, no explanation-capture alongside verdicts, no discussion of a human overriding a trained judge. This stays at "we measure and gate" — it never shows the labeling procedure. **The brief's "human-human agreement + explanation-capture" step is not sourced by this transcript** — that idea comes from elsewhere and should not be cited to this scouting run.

### What this hands EXP-004/EXP-005

EXP-004 failed because rubric-v1 paraphrased the user's rule into one holistic GOOD/BAD, and a single verdict-only judge had no way to reveal that its paraphrase was stricter than Anak's actual judgment. Taste Labs' answer is structurally different: *decompose into several narrow, checkable features* rather than one verdict — feed `docs/experiments/labels/` several small labeled dimensions (length? register? glanceability?) instead of one GOOD/BAD. "Lack of fit" is the same complaint, in a different domain, as the exemplar-matching rule in §3. None of this is evidence that rubric-v2 (user's own words + his labeled pair as few-shot) will pass — only that decomposing the rubric is compatible with it and worth trying alongside it.

## 2. "One Designer + AI. Hundreds of Deliverables." — Vinson Weng, AI Engineer conf (`O1FN4awNEtM`)

- Team of 12–15, one designer, producing every deliverable for a ~7,000-attendee, 140+-sponsor conference: stickers, signage, speaker cards, wayfinding, mascot. Stack: himself + **Devin** (in Slack) + ChatGPT + Figma. "Tools isn't the problem anymore... having a real problem is our advantage." **SOURCE**
- Five-part method, stated directly: **foundation first** (design-system tokens set once) → **reusable designs** (atomic pieces other teams reuse without him) → **automated workflows** (Devin generates pixel-perfect signage from live schedule data) → **validated output** (Devin visually diffs a sponsor banner against the sponsor list — **CLAIM: "100% accuracy,"** his own informal test, no held-out set) → **remove friction** (think as the attendee; handle exceptions on demand, e.g. adding a missing edit button). **SOURCE**
- Fidelity mechanism: a Figma plugin that spec-sheets a frame (spacing/type/color annotated into a PDF) so the agent gets an unambiguous target instead of unnamed "Frame 3, Frame 4" layers. **SOURCE**

### Mapping

What made this work was never the model — it was (1) locked tokens in one place, (2) reusable atomic pieces, (3) an explicit machine-checkable spec instead of inferred intent, (4) a cheap automated diff against ground truth **after** generation, done repeatedly by the agent itself. Step (1) maps to WWP CI tokens + gridgeist, already in place. Step (4) is a gap: the factory line has no per-run visual/content diff against the brief before a human opens the deliverable — `documents-line-checks` is a static suite, not a per-deliverable diff. The Yuanta factsheet rejection ("มั่วมาก" — invented instead of matching the exemplar) is exactly the failure Weng's foundation-first step prevents: he never designs fresh per deliverable, always re-derives from a locked source. Karant's rule — match the exemplar or ask, never invent — is the same discipline, independently reached.

## 3. "The Design-Code Roundtrip That Isn't" — Jonathan Gordon, ReWeaver AI (`NW-jwOVr32w`)

- Defines the ideal (full bidirectional design↔code loop, lossless, with provenance) and states no tool has it — names the Feb-2026 Claude Code→Figma demo and Figma Config's "code is material" claim, both found wanting on inspection. Ran **5 tool setups**, all lossy either direction. **SOURCE**
- Built ReWeaver: scans code+design together, reports **"drift"** across named dimensions (design consistency, code quality, performance, accessibility — worked example: a missing ARIA live region, found and auto-fixed). **CLAIM**: "zero extra token cost," local-LLM-based — vendor's own claim, unverified.
- 12-iteration experiment: pure-LLM iteration on a complex UI **degraded from a 30% fidelity baseline**; adding deterministic guardrails improved it but could not reach 100% — "that 10% is human judgment." **CLAIM** on the numbers; the qualitative shape (guardrails beat raw iteration, humans still needed at the tail) is the real argument.
- Named risk: **"drift over time is the new tech debt"** — a single AI-authored diff looks fine; repeated agentic edits without a deterministic check silently diverge.

### Mapping

Not our problem shape — Karant doesn't round-trip generated code into a design tool. The transferable idea (drift compounds silently across repeated agentic edits unless checked every pass) is already Karant doctrine (`buildability.ts`'s "empty finding list is not this builds," the non-checking-station rule) — corroboration, not a new technique.

## 4. "Design at the Speed of Adjectives" — Paul Bakaus, Impeccable (`v42opQpCy60`)

- Impeccable is a design **skill** (works across Claude Code, Copilot, Cursor, Codex) mapping short adjectives/verbs ("bolder," "quieter," "distill," "harden," "overdrive") to a domain-specific fixed meaning loaded before the agent acts — not a model, not fine-tuning. **SOURCE**
- Central line: **"an adjective with nothing behind it is just a nicer prompt."** For this project "bolder" is defined as hierarchy/scale/decisive type — explicitly *not* gradients or glow — so the word is fixed and auditable, not left to the model's free association. **SOURCE**
- Workflow map: initialization → shaping → crafting/iterating (the adjective layer) → harden/polish → back to the design system. **SOURCE**
- Repeated refusal: **"you cannot one-shot design"** and **"there will be no auto"** — closing a standing PR for automatic verb-selection, because the point is a human choosing the intervention. **SOURCE**
- On taste: **"taste can be amplified... I do not think it can be lab-grown"** — contextual/cultural/personal, sharpened by tooling, not manufactured. Direct disagreement with Taste Labs' trainable-at-scale framing. **SOURCE**

### Mapping

Closest thing here to a counter-argument against EXP-004/005's premise: a bare label or adjective is worthless without a fixed, human-curated definition loaded every time — exactly rubric-v2's plan, and exactly the gap rubric-v1 fell into (no anchor beyond a paraphrase). His refusal to auto-select the word is the same shape as "never self-label": the human's word-choice-with-real-meaning is the part that cannot be synthesized.

## 5. "The Spatial Harness" — Max Drake, tldraw (`XWcXwnysmpY`)

- tldraw's argument: agents are bad at 2D spatial reasoning by default (trained text-in/text-out) and need deliberate engineering to understand a canvas (their "teach" project feeds screenshot + JSON state so the model can reason about shape positions). Built an MIT-licensed agent-starter-kit wrapping that into an agentic harness. **SOURCE**
- **"Fairies"**: multiple agents visible as characters on a shared multiplayer canvas, one as orchestrator assigning tasks, each showing its own to-do state — rationale: **"I don't have to read a chat to know what's going on. I can look at the state of the agents."** **SOURCE**
- **"tech tree"**: their internal launch-tracking dependency graph, extended so each node is a kickable/reviewable coding-agent task, multiplayer. **SOURCE**

### Does a canvas offer anything our card/deck seat lacks?

**Mostly not — different problem, named reason.** Karant's card/deck seat is a shallow read surface — scanning short cards in a lane, not manipulating spatial objects. tldraw's case is for agents reasoning about position, containment, and simultaneous multiplayer manipulation — none of which describes reading a card. The one idea worth naming rather than dismissing: the **orchestrator-visible-to-do pattern** applies to the factory floor's run list (multiple station-runs in flight) — but that's a dashboard-status problem, solvable as a list, which the factory floor already has a version of. Adopting the tldraw SDK would solve a problem Karant doesn't have (2D manipulation) to get a UI idea available more cheaply as a list.

## 6. Verdicts

| Idea | Verdict | Reason |
|---|---|---|
| Decompose a holistic rubric into named sub-features (Taste Labs) | **WORTH STEALING** | Answers why EXP-004's verdict-only grader couldn't reveal the paraphrase gap; still validated against real labels, so it stays a projection not a new ground truth. |
| Fixed, human-authored word definitions loaded per-context (Impeccable) | **WORTH STEALING** | Same shape as rubric-v2; reinforces never self-labeling. |
| Explanation-capture alongside every label | **NOT SOURCED HERE** | Attributed by the brief to a different, unnamed talk — do not cite this scouting run as its evidence. |
| LLM-judge beaten by narrow classifiers (Taste Labs) | **CLAIM, UNVERIFIED** | No methodology shown; a hypothesis to test on our own corpus, not an established fact. |
| Spec-sheet-to-agent over unnamed layers (Weng) | **ALREADY DO** | `v2-requirements.ts` already quotes obligations verbatim or drops them — same discipline. |
| Post-generation diff against ground truth (Weng's sponsor check) | **WORTH STEALING** | Gap: no per-run visual/content diff before human review today. |
| Deterministic drift-guardrails across agentic edits (ReWeaver) | **ALREADY DO** | Matches existing buildability/non-checking-station doctrine, independently reached. |
| Full bidirectional design↔code roundtrip w/ provenance (ReWeaver's goal) | **DELIBERATELY REJECT** | Not our problem shape. |
| Spatial/canvas agent harness (tldraw SDK) | **DELIBERATELY REJECT** for card/deck | Card reading isn't spatial manipulation. |
| Orchestrator-visible agent status (tldraw fairies, concept only) | **WORTH STEALING** | As a list/status view on the factory floor, not a canvas. |
| Brand/style extraction into auditable components (Taste Labs) | **RENT** — beta, invite-only, no public pricing stated | Only useful for a new client with no existing design system; WWP/Yuanta already have theirs. |
| Drift/accessibility scanning of generated UI (ReWeaver) | **RENT if ever needed** — free playground **CLAIM**, no pricing shown | Relevant only if Karant starts generating rendered UI beyond current document outputs. |

## Top 5 by value-per-effort

1. **Split rubric-v1's single verdict into named sub-features.** Edit `scripts/experiments/exp004-run.mjs`'s prompt to ask for 2–3 named checks instead of one GOOD/BAD. Falsifiable: rerun on EXP-004's same two anchor cases — if the breakdown still can't explain why the approved card scored BAD, the decomposition hypothesis itself is falsified, not just rubric-v1.
2. **Author rubric-v2 as Anak's own words + his labeled pair as literal few-shot**, per the existing plan. Concrete change: `docs/experiments/labels/card-quality.jsonl` carries his verbatim rule text, not a paraphrase; new EXP-005 file reruns EXP-004's same anchor cases for direct comparability.
3. **Add a cheap post-generation ground-truth diff to the factory's document line**, modeled on Weng's sponsor-logo check — a new check beside `src/lib/factory/v2-requirements.ts` comparing the generated deliverable's clause list against the brief's verbatim obligations. Falsifiable: run against a known-good WEWEBPLUS deliverable and a deliberately truncated copy; must pass the first, flag the second.
4. **Shelve the Yuanta "มั่วมาก" rejection and the exemplar-matching rule** as a named lesson cross-referenced from CLAUDE.md — currently stated only in this scouting brief's context, not on any shelf.
5. **Do not build or rent a canvas/spatial surface for the card/deck seat.** Zero-cost decision recorded so it isn't re-proposed: the seat ships without it, and tldraw's own talk argues for a canvas only where agents manipulate 2D/spatial objects, which this seat does not do.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
