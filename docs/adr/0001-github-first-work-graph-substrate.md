---
status: accepted 2026-08-13 — adoption criteria agreed 2026-08-09 (PALAD ledger
row "substrate decision"); the two-approve conjunction it waited on is moot,
since #25 closed completed and the standard is Adopted under single-owner phase
(ADR-0003)
---

# GitHub Issues is the work-graph substrate — with written migration triggers

The work graph could live on Linear or Asana, whose native features
(dependencies, MCP servers, dependency-complete notifications) cover more of
the target OS out of the box. We chose GitHub-first because the custom surface
it leaves is the part we would keep custom anywhere (the #25 person-verb
rules), the graph stays beside the code and the already-authenticated agents,
and GitHub's native issue dependencies (GA 2025-08) erased half the original
build cost. Full comparison: `docs/diagrams/karant-work-graph-substrates.src.html`.

"We'll know when to migrate" was rejected as untestable. Four written
triggers replace it — repeated plumbing breakage, a notification failure
costing real coordination, work outgrowing repo-shape, either person reverting
to manual follow-ups. If one fires, the comparison page is re-read and the
decision reopened; the seam (ADR-0002) is what keeps that reopening cheap.

**Armed 2026-08-13 as tripwire #64.** The four triggers above spent five days
as prose nothing checked — the same defect ADR-0002 carried, where a boundary
check was described, run once by hand, called "trusted", and never became a
command. The conditions and the pre-decided route now live in #64, where a
read can check them. **This ADR keeps the reasoning**: the comparison, and why
GitHub was chosen over Linear and Asana anyway. A tripwire detects; it cannot
tell a future reader whether a firing is one the original analysis already
considered and dismissed.
