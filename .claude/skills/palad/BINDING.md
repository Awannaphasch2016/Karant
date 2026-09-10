# Binding — how transitions resolve to execution

**Active binding: [bindings/pocock-v0.md](bindings/pocock-v0.md)**

To execute a PALAD transition, open the active binding and use what it maps for
that transition, honoring the handoff contract in both directions. Swap the
execution layer by changing the Active line above — through `/palad-bind`,
which validates before switching.

## The contract every binding must satisfy

1. **Complete.** Every bound transition in the `palad` state machine is mapped,
   HUMAN, or explicitly UNBOUND. Silence about a transition fails validation.
2. **Real.** Every mapping names execution that exists — a skill present in
   `.claude/skills/`, a command that runs, or a person.
3. **Contracted.** Each mapping carries its **handoff contract**: what the
   execution needs on entry, and what evidence it must hand back. A bare tool
   name is not a binding.
4. **HUMAN stays HUMAN.** VERIFIED → ACCEPTED is a gate. A binding that
   automates it is invalid until the ledger shows that authority can move
   (PALAD §10) — and moving it gets said out loud, never slipped in. The same
   holds for UNSETTLED: a binding may say how the halt is presented, never
   decide on the human's behalf whether an agreement still stands.
5. **Machine-executable.** Every skill a binding names carries a declared
   mode, and every mode is callable by the agent — authority entered once, at
   the port, so nothing below the seam may require a human to type an
   execution-layer command:
   - `invoke` — an agent-invocable skill, called through the Skill tool.
   - `reference` — a human-only skill (`disable-model-invocation: true`)
     executed by reading its files and following them: the whole skill
     directory (SKILL.md plus siblings), arguments and the handoff contract
     honored exactly as if invoked. The flag's safety job passes to the HUMAN
     gates — outward-facing side effects (publishing, posting) still
     wait there.
   - `tool` — a command or MCP tool with implemented logic.
   A human-only skill bound as `invoke` is invalid: the agent cannot call it,
   and the run would leak back to the human through the execution layer's
   interface.
6. **Duties beyond transitions are mapped too.** The HUMAN-brief rendering,
   the shared view's on-demand reconstruction, and the durable home of anything
   that view cannot reconstruct all resolve through the binding like any
   transition; silence about any of them fails validation.

Only files under `bindings/` name execution tooling (plus LEDGER.md's
historical rows, which record which execution ran — data, not instructions).
No PALAD instruction file does; `/palad-bind` checks this, and the check is
canaried like any other.
