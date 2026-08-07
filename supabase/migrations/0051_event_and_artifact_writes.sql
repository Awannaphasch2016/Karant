-- ============================================================================
-- 0051 — TWO WRITES THAT HAVE NEVER WORKED
--
-- Both found by using the product on 2026-08-07, both silent, and both mine.
--
--   1. `run_events` has a SELECT policy and an agent cage and NOTHING ELSE.
--      No INSERT policy, no INSERT grant. `select count(*) from run_events`
--      returns 0 across the whole database — every `gate.opened` event written
--      since 0046 has been discarded by RLS without a word.
--
--      0046's stated reason for existing was that "the gate audit trail has
--      nowhere to live". It still had nowhere to live: the CHECK constraint
--      gained a value that nothing could insert.
--
--   2. `workflow_artifacts` has SELECT, INSERT and a column-level UPDATE and no
--      DELETE at all. So going back a gate — which must destroy what came after,
--      because a document built from a brief you have since changed is not a
--      document about anything — deleted nothing, and the run page went on
--      offering the stale files.
--
-- ----------------------------------------------------------------------------
-- THE ACTUAL DEFECT WAS IN TYPESCRIPT, AND IT IS WORTH NAMING
-- ----------------------------------------------------------------------------
--
-- PostgREST does not error when RLS refuses a write. It reports success having
-- affected zero rows. Both call sites did
--
--     await supabase.from(...).insert(...)          -- no error checked
--     await supabase.from(...).delete().eq(...)     -- no count checked
--
-- so a policy that refused everything read exactly like a policy that allowed
-- everything. The migration below is the fix; ignoring the result is the bug,
-- and the call sites now check.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. run_events — a person may record what they did
--
-- This EXPANDS rights on a table created in 0001, which `CLAUDE.md` says to
-- raise rather than assume. Raised, and the argument is that 0001 created this
-- table for the orchestrator to write and never gave it a way to: the SELECT
-- policy reads `visible_project_ids()` through the run, so the intent is
-- plainly that org members see their own runs' events.
--
-- Narrow on purpose. The same predicate as `run_gates`' INSERT in 0047 — a
-- member, at clearance 20, on a run they can already see. The agent cage from
-- 0001 still applies and still restricts: an agent may write events only for
-- its own run.
-- ----------------------------------------------------------------------------

create policy ins on run_events
  for insert to authenticated
  with check (
    is_org_member(org_id)
    and karant_clearance(org_id) >= 20
    and exists (
      select 1 from runs r
      where r.id = run_events.run_id
        and r.org_id = run_events.org_id
        and r.project_id = any(visible_project_ids())
    )
  );

/* A runner reports through `runner_post_result` and has no business writing an
   event of its own choosing — least of all `run.ended`. 0049. */
create policy run_events_not_runner on run_events
  as restrictive for all to authenticated
  using (not is_runner()) with check (not is_runner());

grant insert on run_events to authenticated;

/* No UPDATE and no DELETE, now or ever. An append-only log whose rows can be
   edited is not a log — it is a draft of what somebody would prefer to have
   happened. Same reasoning as `permission_audit` and `ai_settings_audit`. */


-- ----------------------------------------------------------------------------
-- 2. workflow_artifacts — going back must be able to destroy what came after
--
-- Deleting is the whole point of going back, and it is why this is DELETE and
-- not an `invalidated_at` flag: a released archive that is merely marked stale
-- still has a signed URL, and the run page would have to remember never to
-- offer it. Removing the row removes the offer.
--
-- The bytes stay in R2 under the run's prefix. That is deliberate — an object
-- nobody references costs a fraction of a cent, and losing the ability to
-- explain what a run once produced costs more.
-- ----------------------------------------------------------------------------

create policy workflow_artifacts_del on workflow_artifacts
  for delete to authenticated
  using (exists (
    select 1 from runs r
    where r.id = workflow_artifacts.run_id
      and r.project_id = any(visible_project_ids())
      and karant_clearance(r.org_id) >= 20
  ));

grant delete on workflow_artifacts to authenticated;

comment on policy ins on run_events is
  'Added in 0051. Between 0001 and then this table had no INSERT policy and no '
  'INSERT grant, so every event ever written was discarded by RLS silently — '
  'PostgREST reports a refused write as a success affecting zero rows.';
