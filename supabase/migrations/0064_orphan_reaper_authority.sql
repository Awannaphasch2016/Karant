-- =============================================================================
-- 0064 — THE ORPHAN REAPER STOPS MINTING AUTHORITY FROM run_events
-- =============================================================================
--
-- 0062 closed a measured hole: a caged agent could write its own `gate.opened`
-- row and the trigger would turn it into a pointer, advancing a chain past a
-- human gate. `chain_outbox_enqueue()` refuses when `is_agent()`, and that was
-- canaried in both directions.
--
-- IT GUARDED THE TRIGGER AND NOT THE REAPER, AND THE REAPER PUT IT BACK.
--
-- Measured 2026-08-19, against karant-stage:
--
--   trigger refused the agent's event      : 0 pointer(s)   <- correct
--   ...and then the orphan reaper ran      : 1 pointer(s)   <- the hole
--
-- `reap_orphaned_chains` selected any run with a `gate.opened` or
-- `gate.reopened` event newer than its most recent pointer, and inserted a
-- pointer for it — with no test of who wrote the event. It could not have had
-- one: `run_events` carries org_id, client_id, run_id, ts, type, function_id and
-- payload, and NO ACTOR COLUMN (0001 lines 447-463). Nothing in that table can
-- answer "did a person cause this?".
--
-- So the front door was locked on a fifteen-minute delay to the back one, and
-- the check suite missed it because it tested the trigger's refusal and the
-- reaper's behaviour SEPARATELY and never composed them.
--
-- -----------------------------------------------------------------------------
-- THE FIX IS NOT AN ACTOR COLUMN. THE PREDICATE WAS ANSWERING A QUESTION THAT
-- CANNOT ARISE.
-- -----------------------------------------------------------------------------
--
-- Adding an actor to `run_events` would work and is the wrong shape: it edits an
-- append-only audit table from 0001, leaves every existing row NULL, and needs
-- every writer changed. Worse, it treats the symptom.
--
-- Ask instead what "a gate event with no pointer after it" can actually MEAN.
-- The enqueue is TRANSACTIONAL — that is 0062's entire reason for being a
-- trigger. If a chained run takes a gate event from a person, the pointer exists
-- in the same transaction. Either both landed or neither did.
--
-- So there is exactly one way to observe a gate event with no pointer behind it:
-- THE TRIGGER DECLINED ON PURPOSE. Today that means one thing — an agent wrote
-- it. The predicate matched only the case it must never act on.
--
-- -----------------------------------------------------------------------------
-- WHAT THE REAPER IS ACTUALLY FOR
-- -----------------------------------------------------------------------------
--
-- 0062's own header says it, and the implementation drifted from it:
--
--   "inngest.send() resolving does not mean the function ran. A wrong signing
--    key or Vercel Deployment Protection both make send() succeed while nothing
--    executes, and a row marked sent has left every other predicate."
--
-- That failure has a pointer. It was created, claimed, sent and marked. What is
-- missing is any EVIDENCE THE RUN MOVED afterwards. So the reaper asks that
-- instead, and the agent case disappears from its reach entirely — not because
-- it is filtered out, but because it never had a pointer to begin with.
--
-- The new predicate also cannot resurrect a chain that simply has not started:
-- a first run with no pointer and no delivery is not orphaned, it is waiting for
-- something to enqueue it, and inventing one here would hide that.
-- =============================================================================

create or replace function reap_orphaned_chains(p_idle interval default interval '15 minutes',
                                                p_limit int default 100)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_n int := 0;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if is_agent() or is_runner() then
    raise exception 'not permitted to reap chains' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'reap limit must be between 1 and 1000, got %', p_limit
      using errcode = '22023';
  end if;
  if p_idle is null or p_idle < interval '5 minutes' then
    raise exception 'reap idle threshold must be at least five minutes, got %', p_idle
      using errcode = '22023';
  end if;

  with orphan as (
    select r.id as run_id, r.org_id
      from runs r
     where r.chain_id is not null
       and r.status in ('queued', 'running', 'blocked_ask')
       and r.project_id = any (visible_project_ids())
       and karant_clearance(r.org_id) >= 20

       /*
         A POINTER WAS DELIVERED, AND LONG ENOUGH AGO TO BE A FAILURE.

         This replaces `a gate event newer than the last pointer`, which could
         only ever match an enqueue the trigger deliberately declined — see the
         header. Delivery is the thing the reaper is entitled to reason about,
         because it is the thing this subsystem did rather than something a
         caller asserted.
       */
       and exists (
         select 1 from chain_outbox c
          where c.run_id = r.id
            and c.sent_at is not null
            and c.sent_at < now() - p_idle
       )

       /*
         AND THE RUN NEVER MOVED AFTERWARDS.

         A function that actually ran writes `segment.done` per station. Any
         run_event later than the most recent delivery is proof it was received,
         whatever it went on to do. No event is the signature of send() having
         resolved into nothing.
       */
       and not exists (
         select 1 from run_events e
          where e.run_id = r.id
            and e.ts > (select max(c2.sent_at) from chain_outbox c2
                         where c2.run_id = r.id and c2.sent_at is not null)
       )

       /* Nothing pending, and nothing written so recently it may still be in flight. */
       and not exists (
         select 1 from chain_outbox c
          where c.run_id = r.id
            and ( (c.sent_at is null and c.failed_at is null)
                  or c.created_at > now() - p_idle )
       )

       /* And the attempt ceiling is not laundered — a retired pointer leaves the
          pending index by design, which would otherwise let this write a fresh
          one with attempts = 0 on every pass. */
       and not exists (
         select 1 from chain_outbox c
          where c.run_id = r.id
            and c.failed_at is not null
            and c.failed_at > now() - interval '24 hours'
       )
     order by r.created_at
     limit p_limit
  )
  insert into chain_outbox (org_id, run_id, reason)
  select o.org_id, o.run_id, 'orphan_reaped' from orphan o
  on conflict (run_id) where sent_at is null and failed_at is null
  do nothing;

  get diagnostics v_n = row_count;
  return v_n;
end $$;

comment on function reap_orphaned_chains(interval, int) is
  'Recovers a chain whose event was DELIVERED and never ran — a wrong signing '
  'key or Vercel Deployment Protection both make send() resolve silently. It '
  'reasons only about deliveries this subsystem made, never about run_events, '
  'which carries no actor column and so cannot say whether a person caused it. '
  'See 0064: the earlier predicate resurrected enqueues the trigger had refused.';

select karant_lock_down_routines();
grant execute on function reap_orphaned_chains(interval, int) to authenticated;
