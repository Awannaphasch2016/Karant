-- ============================================================================
-- 0085 — AN EVENT FOR CROSS-LINE CONTEXT, SO #87 F8 BECOMES DECIDABLE
-- ============================================================================
--
-- #87 F8, from the first end-to-end chain walk (trail 1, 2026-08-28): line 2
-- showed zero trace of line 1. Its Interpret note asked "are there existing
-- similar components?" while line 1's confirm note named `ChainStatusBadge`
-- thirteen times; line 2 then re-implemented the component, different bytes,
-- `aria-live` dropped, and documented the reimplementation.
--
-- THE FINDING COULD NOT BE DIAGNOSED FROM OUTSIDE, and that is the part this
-- migration addresses. Two mechanisms produce the identical symptom:
--
--   (a) the handoff EVAPORATES — injection is one station deep, at Interpret,
--       and `sameRunContext` never re-carries it, so nothing past station 3
--       ever sees the previous line
--   (b) the handoff was never BUILT — `priorFor`'s `catch` swallows a failed
--       presigned fetch, so an unreadable note is indistinguishable from a
--       note that said nothing
--
-- Nothing logged the injection, so (a) and (b) were not separable by reading
-- the database afterwards, and a fix for either could be shipped against the
-- wrong one. An event that says WHAT WAS CARRIED and WHAT COULD NOT BE READ
-- separates them at the next walk, without guessing.
--
-- ----------------------------------------------------------------------------
-- WHY A NEW TYPE RATHER THAN A PAYLOAD ON AN EXISTING ONE
-- ----------------------------------------------------------------------------
--
-- `segment.started` is the obvious host and is the wrong one: it is written per
-- station, whereas context is assembled per WALK, and hanging a per-walk fact
-- on a per-station row means reconstructing which of them meant it. A distinct
-- type is also what makes "the walk did not inject anything" READABLE — the
-- absence of a `context.injected` row is itself the observation, which a field
-- that is merely sometimes-null could never be.
--
-- IT RECORDS, IT DOES NOT GATE. Nothing reads this event to decide anything;
-- it exists so the next trail can be diagnosed rather than argued about. A
-- failure to write it must never stop a walk — see the call site.
--
-- Constraint name read from pg_constraint, not guessed — 0046 established that
-- habit for this table and 0050 kept it.
-- ============================================================================

alter table run_events drop constraint if exists run_events_type_check;

alter table run_events add constraint run_events_type_check check (type in (
  'run.created','segment.started','segment.done','ask.raised',
  'ask.answered','artifact.written','precedent.looked_up',
  'budget.warning','run.ended','run.failed',
  'gate.opened',
  -- A person went BACK. payload names the gate they returned to and why.
  'gate.reopened',
  -- What a chained line was HANDED from the line before it, and what could not
  -- be read. #87 F8. Written per walk, never per station.
  'context.injected'
));
