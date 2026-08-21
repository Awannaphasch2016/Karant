# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Karant already has a spec — read it first

This repo carried a domain vocabulary long before these skills arrived, and it does **not** live in `CONTEXT.md`:

- **`CLAUDE.md`** — the operating rules. Auto-loaded; it is the authority. Read it before anything here.
- **`docs/spec/SPRINTS.md`** — execution order S0–S7, plus the build log and post-mortems.
- **`docs/spec/PHASE-1.md`** — why each decision went the way it did.
- **`docs/adr/0000-anthropic-direct-key.md`** — a standalone decision record that predates `docs/adr/`. Treat it as an ADR; if a later ADR touches model access, reconcile the two rather than leaving both standing.

Neither `CONTEXT.md` nor `docs/adr/` exists yet. When `/domain-modeling` creates them, they **supplement** the files above and never restate or override them — `CLAUDE.md` says not to re-derive a decision already written down.

## Before exploring, read these

- **`CONTEXT.md`** at the repo root, or
- **`CONTEXT-MAP.md`** at the repo root if it exists — it points at one `CONTEXT.md` per context. Read each one relevant to the topic.
- **`docs/adr/`** — read ADRs that touch the area you're about to work in. In multi-context repos, also check `src/<context>/docs/adr/` for context-scoped decisions.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo (most repos):

```
/
├── CONTEXT.md
├── docs/adr/
│   ├── 0001-event-sourced-orders.md
│   └── 0002-postgres-for-write-model.md
└── src/
```

Multi-context repo (presence of `CONTEXT-MAP.md` at the root):

```
/
├── CONTEXT-MAP.md
├── docs/adr/                          ← system-wide decisions
└── src/
    ├── ordering/
    │   ├── CONTEXT.md
    │   └── docs/adr/                  ← context-specific decisions
    └── billing/
        ├── CONTEXT.md
        └── docs/adr/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `CONTEXT.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal — either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders) — but worth reopening because…_
