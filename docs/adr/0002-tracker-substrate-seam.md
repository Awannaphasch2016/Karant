# Substrate knowledge lives in exactly one component

Every part of the work-graph tooling reaches the tracker through named
operations in a single file (`.claude/skills/work-graph/tracker-ops.md`);
nothing else runs a tracker command, spells a label string, or knows how an
edge is stored. This is why ADR-0001's migration triggers are credible: a move
to Linear, Asana, or GitHub's native dependencies rewrites one file, and the
procedures above it never notice. The boundary is checked by grep
(CLI-invocation and label-string patterns match the seam file only) — a check
that has already caught two real leaks on the day the seam was built, which is
what makes it trusted.
