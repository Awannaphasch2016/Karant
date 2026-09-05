---
name: palad-bind
description: Inspect, validate, or swap the PALAD execution binding — the one file where the protocol layer touches execution tooling.
disable-model-invocation: true
argument-hint: "validate · swap <binding> · new <name>"
---

Manage the seam between the PALAD layer and its execution tooling. The binding
is the only place they touch; this skill keeps that true.

## Validate (also runs before every swap)

Report each check with the command run and its output.

1. **Complete** — every transition in the `palad` skill's table is mapped,
   HUMAN, or explicitly UNBOUND in the active binding, **and so is every duty
   beyond transitions** that BINDING.md rule 6 requires. Silence about either
   fails: a binding that simply never mentions the shared view's reconstruction
   would otherwise validate clean while leaving the agent to improvise.
2. **Real** — every skill named in the binding exists (`ls .claude/skills/`);
   every named command exits clean on `--help`.
3. **Contracted** — every mapping fills both handoff columns: entry needs and
   evidence handed back.
4. **Isolated** — build the execution-skill name list (`ls .claude/skills/`
   minus `palad*`), then grep the PALAD layer (`.claude/skills/palad*`,
   excluding `bindings/` and `LEDGER.md` — the ledger is data and legitimately
   records which execution ran) for `/<name>` tokens: zero hits. This check is
   canaried like any other: plant a name in a PALAD file, watch validation go
   red, remove it, and record the canary in the ledger the first time.
5. **Machine-executable** — in the binding table's Execute column (prose
   mentions are context, not mappings): every named skill carries a mode tag
   (`invoke` / `reference` / `tool`), and no skill tagged `invoke` carries
   `disable-model-invocation: true` in its frontmatter — cross-check the
   column's `` `/name` (mode) `` pairs against a grep of the skills'
   frontmatter. Canaried both ways: flip one `reference` tag to `invoke` and
   plant one untagged name in a cell; watch each go red; restore.

## Swap

Validate the target binding first, then change the Active line in
`palad/BINDING.md`, then re-run validation. Append a ledger row — a binding
swap is exactly the A/B evidence PALAD §12 wants: same protocol, different
execution, compare acceptance rate, retries, and cost across the boundary.

## New binding

Copy the active binding's table skeleton (transition + contract columns) into
`bindings/<name>.md` with every Execute cell UNBOUND, and hand it to the
author. A new execution layer is bound transition by transition, each with its
contract — never wholesale.
