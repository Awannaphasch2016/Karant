# Third-party skills in this directory

`.claude/skills/` holds two kinds of skill, and nothing in a directory listing
tells them apart. This file does.

## Vendored — 35 skills from `mattpocock/skills`

Installed by `/setup-matt-pocock-skills` on 2026-08-06 and committed here on
2026-08-13.

- **Upstream:** <https://github.com/mattpocock/skills> — public, **MIT**.
- **Provenance and pinning:** `skills-lock.json` at the repo root records, per
  skill, its `source`, `sourceType`, the upstream `skillPath`, and a
  `computedHash` of the file as installed. That file is the integrity record;
  these directories are what actually runs.

**Why the files are committed rather than the lock alone.** A skill is
executable instruction — an agent reads it and acts. A hash tells you something
changed; committed files let you *diff the behaviour that changed*. At 241 KB
across 96 text files the size argument for install-per-dev does not survive
contact with the benefit. Recorded against Nordize/karant#27, which raised the
question; #28 (a shared `Nordize/agent-skills` repo) stays open and is not
foreclosed — these can be extracted later.

**Updating them.** Re-run the installer, then commit the diff. A behaviour
change upstream should arrive as a reviewable diff, never as a silent
re-install: the whole point of committing them is that a skill cannot change
under you without a commit saying so.

## Authored here — not third-party

`work-graph`, `palad`, `palad-run`, `palad-bind`, `palad-evolve`,
`scenario-test`, `why`, `explain-visually`, `preference`, `quizz`, `shelve`,
`semantic-alignment` — renamed from semantic-refactor 2026-08-28 — (both also promoted, parameterised, to the `authoring`
plugin on `Awannaphasch2016/claude-plugins` — the copies here are the
incubation originals, per #47).

These are ours, carry this project's knowledge, and are absent from
`skills-lock.json` — which is the mechanical test for which kind a directory
is. `CLAUDE.md` explains how the vendored ones learn this repo:
`docs/agents/`, `CONTEXT.md` and `preferences/` are the provision.
