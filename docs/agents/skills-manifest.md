# Skills manifest — where each of the 58 came from

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

Anak asked on 2026-09-19 which skills are ours, which are Matt Pocock's, and
where we improved on his. **Nothing in the repo could answer that.** Of 58
skills, frontmatter carried `name` and `description` 58 times, `license` twice,
and a source, version or commit **zero** times. `setup-matt-pocock-skills` did
not even hold a URL to the repo it is named after.

This file is the answer, and the first honest thing it has to say is what it
cannot tell you.

## The finding: drift with no direction

Measured against `mattpocock/skills@c55ee46` (2026-09-18):

| | count |
|---|---|
| Karant's own | **22** |
| derived from `mattpocock/skills`, DRIFTED from upstream | **31** |
| derived, byte-identical to upstream | **3** |
| third-party vendored (`unslop`, `typesafe-ai`) | **2** |

**A drift is not an improvement, and the byte counts lie about which way it
runs.** Two measured cases:

- `teach` is +1 byte and looks like ours. The whole difference is that
  **UPSTREAM removed an em-dash**. We did not edit it; **we are stale**.
- `diagnosing-bugs` is +391 and genuinely carries a Karant block routing
  un-rerunnable faults to `/why`. But **upstream added a `## Redact` section we
  do not have** — "redact every secret before showing command output" — which,
  given the service-role-key finding the same day, is one we want.

So the 31 are a mix of our edits, their updates, and both at once. **Without a
recorded base commit the direction is unrecoverable**, and no amount of diffing
now will recover it. That is the cost of vendoring without provenance, paid
once and in full.

## What this file establishes

**A baseline exists from today.** `mattpocock/skills@c55ee46`, 2026-09-18, is
the pin. Every future comparison is against a known point, so the next drift
report can say who moved.

The repair shape (agreed 2026-09-19, unbuilt): **upstream pristine + local
deltas**, the Debian patch-series model — so a skill can be modified AND
updated, which vendoring alone made mutually exclusive. And per the same
conversation, a merge is only safe where an eval can tell you the merged skill
still behaves; prompts have no compiler, so **provenance tells you what
changed and only an eval tells you whether it still works.**

## The manifest

| skill | origin | status vs upstream @ c55ee46 | note |
|---|---|---|---|
| `ask-matt` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `before-after` | karant | own |  |
| `claude-handoff` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `code-review` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `codebase-design` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `diagnosing-bugs` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `doppler` | karant | own |  |
| `explain-visually` | karant | own |  |
| `gamma` | karant | own |  |
| `gap` | karant | own |  |
| `git-guardrails-claude-code` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `grill-me` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `grill-with-docs` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `grilling` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `handoff` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `harness-tips` | karant | own |  |
| `implement` | mattpocock/skills | identical |  |
| `improve-codebase-architecture` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `loop-me` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `map-workflow` | karant | own |  |
| `maturity-ladder` | karant | own |  |
| `migrate-to-shoehorn` | mattpocock/skills | identical |  |
| `palad` | karant | own |  |
| `palad-bind` | karant | own |  |
| `palad-evolve` | karant | own |  |
| `palad-run` | karant | own |  |
| `preference` | karant | own |  |
| `prototype` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `quizz` | karant | own |  |
| `refactor` | karant | own |  |
| `report-visually` | karant | own |  |
| `research` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `resolving-merge-conflicts` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `scaffold-exercises` | mattpocock/skills | identical |  |
| `scenario-test` | karant | own |  |
| `semantic-alignment` | karant | own |  |
| `setup-matt-pocock-skills` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `setup-pre-commit` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `setup-ts-deep-modules` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `shelve` | karant | own |  |
| `tdd` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `teach` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `to-questionnaire` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `to-spec` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `to-tickets` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `tool-preflight` | karant | own |  |
| `triage` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `typesafe-ai` | typesafe-ai/skills | vendored | MIT, vendored 2026-09-18 |
| `unslop` | theclaymethod/unslop | vendored | MIT, v2.3.0, vendored 2026-09-19 |
| `wait-what` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `wayfinder` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `why` | karant | own |  |
| `wizard` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `work-graph` | karant | own |  |
| `writing-beats` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `writing-for-agents` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `writing-fragments` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
| `writing-shape` | mattpocock/skills | DRIFTED | direction unknown — no base commit |
## Upstream skills we do NOT hold

`mattpocock/skills` carries 38; we hold 34 of them. The four absent were never
recorded as declined, so their absence is silence rather than a decision.

## How to re-measure

```bash
git clone --depth 1 https://github.com/mattpocock/skills.git /tmp/matt-src
# per skill: cmp upstream SKILL.md against .claude/skills/<name>/SKILL.md
```
