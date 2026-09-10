---
name: tool-preflight
description: Before building any tool, deliverable, or capability, check whether the optimal instrument for it already exists — a skill, a library, a product, a pattern this repo already holds. If the answer is unknown, launch a scout to find it, then build with what it found. Use the moment a build is about to start ("let's build X", "I'll implement Y", "we need a tool that…", reaching for a hammer), and whenever a capability gap is named. Not for exploration with no build in view — that is /reconnaissance territory.
---

# Tool preflight

A **pre-build gate**. Ruled by Anak, 2026-09-03, watching an agent almost
install a "Hyperframe skill" to build a deck a prior scout had already ruled
should be a self-contained HTML deck. The waste it prevents is two-sided:
**reinventing** something that already exists, and **building with the wrong
instrument** because nobody looked first.

The principle in one line: *recognize the thing to do → check whether the
optimal instrument already exists → scout if it does not → then build, with
what you found.* The check is cheap; a day spent building the wrong tool is
not.

## The relationship to reconnaissance

This is **not** `/reconnaissance` (explore the territory, licence-free,
priority-free, lands a dated record whether or not anyone asked again). That
one surveys a *domain*. This one fires one step earlier and narrower: on the
**toolbox**, as a gate immediately before Execute, when a specific build is
about to start. A recon pull answers "what is out there"; a tool preflight
answers "do I already have the right thing for *this build*, and if not, what
is." A preflight that finds a gap *launches* a recon pull to fill it — they
chain, they are not the same.

## The gate — run before the first line of the build

1. **Name the instrument the build needs**, concretely. Not "a UI" — "a
   navigable slide deck," "a Thai-capable PDF extractor," "a per-decision
   delegation flag." The check is only as good as this naming.

2. **Search what already exists, in this order — cheapest first:**
   - **This repo.** A skill under `.claude/skills/`, a library already in
     `package.json`, a module, a pattern named in `CLAUDE.md`/`CONTEXT.md`, a
     prior **dated record under `docs/record/`** (the scouts leave these — a
     `*-scout-*.md` may already hold the answer). Grep before you assume.
     Karant's own primitives count: a DSL projection, an existing station, a
     one-door module.
   - **The harness.** An available skill (the `Skill` tool's list), an MCP tool,
     a deferred tool. "Does a skill already do this?" is the question that
     started this gate.
   - **The world.** Only if the two above came up empty — a library, a product,
     an open-source project. This is where a recon pull is launched.

3. **Decide, and say which:**
   - **have it** — name the instrument and use it. Done; build.
   - **gap, known fix** — the search named the optimal instrument (a prior
     scout, an obvious library). Adopt it, subject to the licence rule below,
     and build.
   - **gap, unknown fix** — launch a **recon pull** to find the optimal
     instrument, *then* build. Do not build on a guess to save the scout.

4. **Record the finding** where the build will look next time — a dated
   `docs/record/*-scout-*.md` for a real survey, or a `gap` entry if the
   instrument should exist and does not. A preflight whose answer evaporates
   makes the next session run it again.

## What the gate is not allowed to become

- **A stall.** For a trivial, obvious instrument (the repo's own idiom, a
  library already imported), the gate is one grep and one sentence — not a
  scout, not a ceremony. Reserve the launch-a-scout branch for a genuine
  unknown. A gate that always fans out an agent gets routed around, which is
  how interlocks die (the lane.mjs lesson).
- **A licence filter.** Finding an instrument is licence-free; the licence
  check is a *landing-rite* fired at adoption/shipping, not at discovery
  (the standing licence ruling). Record each candidate's licence as a fact for
  that later gate; never let it prune the search.
- **A substitute for building.** The gate ends at "here is the instrument";
  it does not do the build.

## Done when

The build knows which instrument it is using and why, the choice was checked
against repo → harness → world rather than assumed, and — if a scout ran — its
finding is a dated record the next build will see.
