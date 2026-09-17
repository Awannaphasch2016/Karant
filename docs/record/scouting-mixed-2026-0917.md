# Scouting — mixed batch, 2026-09-17

Five transcripts, five different kinds of source. Judged separately; not blended.

## 1. "I'm Tired of OpenClaw & Hermes" (Ras Mic)

**Evidence kind:** opinion/anecdote, laced with two undisclosed promotional segments (a paid-style Mobin MCP pitch, and self-promotion of his own products — the Eve framework, Bezel, the Pluto agent).

- OpenClaw: cites real user tweets ("every damn day with a new update," "cost me 2 hours") — reasoned point is *update instability breaks production agents*, backed by third-party complaints, not just his own taste.
- Hermes: "same problems, lesser degree" plus "unnecessary preloaded skills" — the second half is taste, not argued.
- Grockbot: single-thread-per-agent is a real structural complaint (wants multiple conversation threads with the same agent) — a design critique, not venting.
- No benchmarks, no reproducible test anywhere in the video — every claim is testimonial.
- The video's own structure undercuts its "I calmly evaluated and moved on" framing: a sponsor segment and a founder pitching his own competing product are folded into what presents as neutral commentary.
- **Verdict:** useful as a source of *questions to check ourselves against* (below), useless as evidence of what works — it never demonstrates a working alternative under load, only demos it working once, on camera, for the person who built it.

## 2. "Stop Vibe Coding" (Traversy Media)

**Evidence kind:** demo — a full screen-recorded build (plan → scaffold → feature loop → check/audit → deploy to Render), self-narrated, not benchmarked against alternatives.

- Workflow: two up-front plans (project + build) → generated `overview.md` kept in permanent context → per-feature loop (spec → implement → check → audit → complete) with git branch-per-feature and squash-merge.
- Explicit gate discipline: "walk me through it" step-by-step review, a `/check` (functional) and `/audit` (code-quality/security) pass *before* merge — separate concerns, not one blended review.
- Context hygiene as a named practice: clears context after each completed feature because everything needed is re-derivable from committed files, not memory.
- One caught regression shown on-camera: a CSS min-width bug found and fixed *during* the `/implement` step, not after.
- Test scaffolding (`/tests`) reads existing stack conventions (already recorded from onboarding) rather than assuming a runner.
- **Verdict:** the closest thing here to a transferable practice — plan-first, gated build loop, functional check separate from code-quality audit, explicit context-clearing discipline — worth comparing against our own sprint/gate discipline (PALAD, FACTORY.md stations), not adopting wholesale.

## 3. "Deja de Hacer Diagramas a Mano… Prueba Archify" (Fazt Code, Spanish)

**Evidence kind:** demo, Spanish-language, enthusiastic tool review (no clear sponsor disclosure, but promotional in tone).

See dedicated section below.

## 4. "This AI Startup Is Making Powerful AI Models" — Desert Ant Labs (Better Stack)

**Evidence kind:** demo — presenter hands-on tests 12 shipped on-device micro-models, largely against the vendor's own marketing claims, with some of his own adversarial probing.

See dedicated section below.

## 5. "Rubin Ultra Drops From 1TB to 192GB of HBM" (SemiAnalysis)

**Evidence kind:** technical/industry analysis by domain specialists, citing named specs (stack height, GB/die, yield economics) — an argued thesis, not first-hand measurement by the hosts themselves.

- Nvidia's Rubin Ultra spec was cut from 1TB HBM4E (16-high, 4 compute dies) to 192GB HBM4 (8-high, 2 compute dies) — first time a flagship Nvidia GPU generation shipped with *less* capacity than its predecessor (288GB on Blackwell Ultra / vanilla Rubin).
- Cause: HBM/DRAM wafer shortage. Taller stacks compound yield loss per layer and cost ~2–3× per GB versus low stacks, while per-cube bandwidth is fixed regardless of height — so $/bandwidth is much better at 4–8-high ("almost a free lunch").
- Why less capacity is tolerable: model parameter counts haven't scaled as aggressively as assumed (Kimi K3 at 2.8T vs. rumored ~10T for frontier closed models); quantization and an 8× larger scale-up domain (NVL72→NVL576) give more aggregate headroom even with less HBM per chip.
- Token-generation speed is bandwidth-bound, not capacity-bound — stacking more capacity doesn't make existing-size models faster, so the "add capacity" instinct from 2–3 years ago is being deliberately reversed.
- Downstream: more harvestable HBM cubes shifts the industry bottleneck to leading-edge logic (TSMC) and substrate/PCB supply, and frees DRAM wafers for commodity server DRAM (helping a parallel CPU starvation problem).
- **Actionability for a team that rents inference (us):** essentially none directly — this is a 12–18-month-out hardware BOM/yield story aimed at hyperscalers negotiating HBM allocation, not at API consumers. The one indirectly relevant, and still speculative, read: the hosts' own argument implies frontier model *sizes* are not about to balloon 10×, which is weak secondhand evidence against a near-term jump to dramatically more expensive-to-serve models. That's an inference from the transcript, not a finding in it — flagged as such, and it changes nothing in any Karant file today.

---

## The skeptical take, audited against our own practice

Ras Mic's arguments, taken as claims, checked against Karant:

1. **"Frequent tool updates break production agent setups."**
   Exposure: partial. We don't pin a Claude Code CLI version or canary our own hooks/skills against a harness update — `npm run guards` and the `*-checks` suites catch regressions in *our* code, but nothing catches a harness update silently changing skill-loading or hook behavior. Not guarded.

2. **"Preloaded skills accumulate cruft nobody asked for."**
   Partially guarded — skills here are opt-in and description-triggered rather than always-loaded, and `/shelve` + `writing-for-agents` exist specifically to keep agent-facing writing placed deliberately rather than accumulating. Still no audit that periodically prunes unused skills.

3. **"I want multiple threads with the same agent, not one chat."**
   Guarded — `src/lib/workflow/thread.ts` gives each run its own persisted thread; multiple runs are naturally multiple threads. This is closer to what he's asking for than either OpenClaw or Grockbot, per his own description.

4. **The unstated claim worth taking most seriously:** even a video framed as "I got tired of the hype and switched" contains an undisclosed sponsor segment and self-promotion of the creator's own competing product, inside the same breath as the critique. That's the actual lesson for us, not any specific tool opinion: a source arguing against enthusiasm can still be interested. This report and any future scouting note must keep "argument" and "opinion of an interested party" in separate columns — which this file does, and which `docs/record/` scouting notes should keep doing.

## Archify — real potential for ISO-doc / C4 work?

Archify is a skill (`npx skill add`, works in Claude Code/Codex/Cursor) that turns a natural-language prompt (optionally backed by live AWS CLI/console access) into an interactive HTML diagram — zoomable, per-node highlight playback, exportable to PNG/SVG/WebM/JPG.

- **Free tier:** installation is free (a skill, not a hosted SaaS); cost is just the harness's own token spend generating it. No separate paywall shown.
- **Doctrine risk — real, and specific:** every diagram is a *fresh LLM generation from a prompt*, not a compile from a stable source file. The presenter regenerates a "queue system" diagram in a second harness and gets a differently-structured result — there is no evidence two runs of the same prompt reproduce the same diagram. That is the opposite of what `docs/diagrams/karant-flow.src.html` + `tools/build-flow-doc.mjs` guarantee: one checked-in source, a deterministic build, and the build is *executed against DOM stubs before it's trusted* (per this repo's own lesson on gitignored/derived build inputs). Archify's diagram IS its own source and its own state — nothing to rebuild it from, and no build-time verification step at all.
- **Verdict:** plausible for a throwaway internal explainer (onboarding visual, a Slack screenshot) — never for the ISO documentation package, where a diagram must trace back to a reviewable, re-buildable source. Not a replacement for the mermaid pipeline; a different, less accountable category of artifact.

## Desert Ant Labs / SemiAnalysis — potentials?

**Desert Ant Labs:** nothing actionable. These are on-device consumer micro-models (speech transcription, filler-word removal, emoji suggestion, shape recognition) for phone/laptop apps — a different product category from Karant's server-side Postgres/PostgREST retrieval over Thai government documents. The one conceptually adjacent capability, PII redaction, was shown in the presenter's own testing to miss a password and a Canadian SIN number — if anything a cautionary example against trusting a client-side classifier as a logging gate, reinforcing rather than changing our existing DB-level sensitivity model (0005). Saying "nothing actionable" here is the honest answer.

**SemiAnalysis:** nothing actionable *for us specifically* today, as detailed above — a hyperscaler/HBM-allocation story, not an inference-pricing one. Worth knowing exists; not worth acting on.

## Verdicts + top items

Nothing in this batch justifies an immediate code or file change. Two registrable potentials, one memory note:

1. **Potential — Archify as an internal-only explainer tool**, never for the ISO deliverable. Falsifiable exercise before even considering it: install via `npx skill add` in a scratch worktree, generate the same prompt twice, diff the two HTML outputs. If they differ non-trivially (structure, node count, or layout — not just cosmetic), that confirms non-determinism and rules Archify out for anything beyond disposable visuals.
2. **Gap, not a fix** — no canary exists against a Claude Code CLI (harness) update silently changing skill/hook behavior underneath us, per Ras Mic's actual (non-promotional) complaint about OpenClaw. Worth filing with `/gap`, not worth building a check for today on this evidence alone.
3. No third item earns a place — the remaining three sources (Traversy's workflow, Desert Ant Labs, SemiAnalysis) are interesting reading with no concrete Karant action attached.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
