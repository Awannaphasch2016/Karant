---
status: proposed — adoption criteria agreed 2026-08-09 (PALAD ledger row
"substrate decision"); awaiting the #25-style two-approve conjunction
---

# GitHub Issues is the work-graph substrate — with written migration triggers

The work graph could live on Linear or Asana, whose native features
(dependencies, MCP servers, dependency-complete notifications) cover more of
the target OS out of the box. We chose GitHub-first because the custom surface
it leaves is the part we would keep custom anywhere (the #25 person-verb
rules), the graph stays beside the code and the already-authenticated agents,
and GitHub's native issue dependencies (GA 2025-08) erased half the original
build cost. Full comparison: `prompt/karant-work-graph-substrates.src.html`.

"We'll know when to migrate" was rejected as untestable. Four written
triggers replace it — repeated plumbing breakage, a notification failure
costing real coordination, work outgrowing repo-shape, either person reverting
to manual follow-ups. If one fires, the comparison page is re-read and the
decision reopened; the seam (ADR-0002) is what keeps that reopening cheap.
