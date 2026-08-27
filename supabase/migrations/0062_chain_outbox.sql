-- =============================================================================
-- 0062 — THE TRANSACTIONAL OUTBOX FOR CHAINED WORKFLOWS
-- =============================================================================
--
-- prompt/CHAINS.md §2 and §9 Phase 2.
--
-- -----------------------------------------------------------------------------
-- §0 — REVIEW RECORD, AND THE ONE DEBT THIS MIGRATION CARRIES
-- -----------------------------------------------------------------------------
--
-- Seven agents across three lenses reviewed the first revision: THIRTEEN
-- defects, five blocking. All thirteen are addressed here, and the fixes were
-- verified by applying this file inside a rolled-back transaction against
-- karant-stage and probing the behaviour, not by re-reading it.
--
-- The thirteenth was a security regression, and it was CONFIRMED BY MEASUREMENT
-- before being fixed. 0001 line 677:
--
--   create policy agent_cage on run_events as restrictive for all to authenticated
--     using (not is_agent() or (org_id = agent_org() and run_id = agent_run()))
--                           ^^ TRUE for an agent acting on its own run
--
-- `run_gates` has no such clause — CLAUDE.md calls it "the ONLY table whose
-- agent cage has no escape clause", and 0047 withheld it deliberately so that
-- "a gate is opened by a human, or it is not opened". A caged agent carrying
-- full claims wrote a `gate.opened` row and the trigger produced a pointer: a
-- caged driver could enqueue its own advance past a human gate.
--
-- Closed in `chain_outbox_enqueue()` — an event written while agent claims are
-- present produces no pointer. Canaried in both directions: the agent's event
-- now yields zero pointers and is still recorded in the audit trail, and a
-- human's event still yields one.
--
-- THE DEBT: that is ANALYTICAL enforcement, a check inside the single writer,
-- where this project prefers STRUCTURAL — a shape through which the wrong thing
-- cannot be expressed. The structural answer is a dedicated signal table
-- carrying 0047's cage verbatim. It belongs beside `run_chains` in Phase 3,
-- when there is a table to put it next to. Chosen deliberately on 2026-08-19:
-- close the hole now at the one writer, move it into the schema later.
--
-- -----------------------------------------------------------------------------
-- WHY A TRIGGER AND NOT A send() IN APPLICATION CODE
-- -----------------------------------------------------------------------------
--
-- Advancing a chain needs two things: the state change lands in Postgres, and
-- something tells the scheduler to run the next station. Those are two systems
-- and a transaction covers one of them. Put the second in application code and
-- every present and future path has to remember it.
--
-- This codebase's signature failure is a path that forgets, and it is silent
-- every time. `run_events` had no INSERT policy from 0001 until 0051 and held
-- ZERO rows across the database, while an audit trail was 0046's whole
-- justification. 0039 shipped a column REVOKE its own comment called
-- load-bearing, and it did nothing.
--
-- So the enqueue is not remembered. It is made impossible to omit.
--
-- -----------------------------------------------------------------------------
-- WHY run_events RATHER THAN run_gates OR runs.status
-- -----------------------------------------------------------------------------
--
-- A first draft hung its triggers off `run_gates` and `runs.status`. Reviews
-- refuted it, and the corrected picture — after a second round found the first
-- round overstated — is:
--
--   · `run_gates`: Factory V2 REFUSES to write it, in a comment at
--     factory-v2/actions.ts, for the reason quoted in §0. That refusal stays.
--   · `runs.status = 'blocked_ask'`: no code under src/ writes it DIRECTLY, but
--     0056's karant_raise_loop_ask does — `update runs set status='blocked_ask'`
--     at 0056:112 — invoked from factory-v2/actions.ts when an Execute loop
--     stalls. The first review called this dead and it is not.
--
--     It is still the wrong signal, for a better reason: a transition INTO
--     blocked_ask is a chain STOPPING. Enqueuing there would start a run that
--     re-reads the row, finds a gate in front of it, and returns. Inert, and
--     therefore silent.
--
-- -----------------------------------------------------------------------------
-- ONLY TWO TYPES FIRE IT, AND THAT WAS COUNTED
-- -----------------------------------------------------------------------------
--
-- `run_events.type` declares TWELVE values (0001, widened by 0046 and 0050).
-- The application writes FOUR:
--
--   gate.opened      2x   a person recorded a decision          <- fires
--   gate.reopened    3x   a person sent back, or corrected      <- fires
--   segment.done     1x   the driver, after every station       <- MUST NOT fire
--   artifact.written 1x   the Factory's dispatch path           <- does not fire
--
-- segment.done is the dangerous one: the driver writes it after EVERY station,
-- so including it would enqueue the run that is already running, and the
-- duplicate is inert and therefore silent.
--
-- -----------------------------------------------------------------------------
-- WHO DRAINS THIS
-- -----------------------------------------------------------------------------
--
-- A person's request, not a background job. Every function below requires a
-- non-null auth.uid() and refuses is_agent(), and that is deliberate: this is
-- api/ingest/drain's doctrine, whose header says "There is no worker principal
-- and no service-role key... which is also why the reaper runs here rather than
-- in a standalone cron job with no user to be."
--
-- It fits chains better than a cron would. A gate opens BECAUSE A PERSON
-- CLICKED, so a signed-in user is present at the exact moment an enqueue is
-- needed. The drain is a post-commit step on the request that opened the gate.
-- Chains still advance unattended BETWEEN gates — Inngest does that.
--
-- THE ROUTE THAT CALLS THESE DOES NOT EXIST YET. Nothing in src/ or scripts/
-- calls any function here, and vercel.json declares no crons. Until that route
-- ships, this schema is inert. Stated because a reviewer had to discover it.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1 — the marker that says a run is one line of a chain
-- -----------------------------------------------------------------------------
--
-- Without it the trigger cannot tell a chained line from a run somebody drove by
-- hand at /factory-v2, and would fire for both. Phase 2's acceptance list
-- requires proving the NEGATIVE case, so the marker is a prerequisite of the
-- test rather than a convenience.
--
-- 0057 is the precedent for adding a column to `runs`, and it MEASURED that the
-- table carries only table-level grants, so no column grant is needed.
--
-- NO FOREIGN KEY. `run_chains` is Phase 3's table.
alter table runs add column if not exists chain_id uuid;

comment on column runs.chain_id is
  'Which chain this run is one line of. NULL means a run driven by hand from '
  '/factory-v2, which the outbox trigger ignores. No FK yet: run_chains is '
  'Phase 3. WRITE-ONCE — see runs_chain_id_immutable().';

create index if not exists runs_chain_idx on runs (chain_id) where chain_id is not null;

-- The reaper below asks "has anything happened to this run lately" by looking at
-- run_events. 0001 indexes that table on (run_id, id desc), not on ts.
create index if not exists run_events_run_ts_idx on run_events (run_id, ts desc);

-- -----------------------------------------------------------------------------
-- chain_id IS WRITE-ONCE, AND THE REASON IS THAT IT ARMS EVERYTHING
-- -----------------------------------------------------------------------------
--
-- 0001 grants `update on runs` at TABLE level, and RLS cannot restrict columns.
-- So without this, any member with project visibility and clearance 20 could
-- PATCH {"chain_id": null} and silently disarm both the enqueue AND its only
-- safety net — the trigger returns early, and the orphan reaper stops seeing the
-- run — with no audit trail anywhere on `runs`.
--
-- One-way: NULL may become a value; a value may never change or be cleared.
create or replace function runs_chain_id_immutable()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.chain_id is not null and new.chain_id is distinct from old.chain_id then
    raise exception
      'runs.chain_id is write-once: run % is already part of chain %', old.id, old.chain_id
      using errcode = '42501';
  end if;
  return new;
end $$;

create trigger runs_chain_id_immutable_trg
  before update of chain_id on runs
  for each row
  execute function runs_chain_id_immutable();


-- -----------------------------------------------------------------------------
-- 2 — tunables, named for THIS subsystem
-- -----------------------------------------------------------------------------
--
-- 0021 set the precedent and gave the reason: it created karant_captioning_lease()
-- rather than reuse karant_extraction_lease(), because a lease sized for one
-- stage reaps a healthy worker in another.
--
-- FIVE MINUTES, NOT TWO. 0015's header states the rule — a lease must be
-- "comfortably longer than the drain budget" — and a two-minute lease against a
-- drain that may run to maxDuration = 300 guarantees that late marks in a batch
-- silently fail, which re-sends messages that already arrived.
create or replace function karant_chain_outbox_lease()
returns interval language sql immutable as $$ select interval '5 minutes' $$;

comment on function karant_chain_outbox_lease() is
  'How long a claimed pointer stays claimed. Longer than the drain route budget '
  'on purpose: 0015 records that a lease shorter than the budget reaps a healthy '
  'worker, and here it would also make a successful send unrecordable.';

create or replace function karant_chain_outbox_max_attempts()
returns int language sql immutable as $$ select 5 $$;

comment on function karant_chain_outbox_max_attempts() is
  'After this many claims without a result a pointer is marked failed_at. It is '
  'NOT karant_max_attempts(), which already governs three unrelated subsystems.';


-- -----------------------------------------------------------------------------
-- 3 — the outbox
-- -----------------------------------------------------------------------------
create table chain_outbox (
  id          bigint generated always as identity primary key,
  org_id      uuid not null references orgs(id) on delete cascade,
  run_id      uuid not null references runs(id) on delete cascade,

  -- THREE writers, three values. The first draft declared two and then had the
  -- orphan reaper write one of them for a pointer no gate produced — a column
  -- whose own comment says a wrong value sends the reader to the wrong half of
  -- the pipeline.
  reason      text not null check (reason in ('gate_opened', 'gate_reopened', 'orphan_reaped')),

  attempts    int not null default 0,
  claimed_at  timestamptz,

  -- WHO holds the claim. Without it, "a claim the caller made" is not what the
  -- code enforces — mark_sent could only ask whether SOMEBODY had claimed within
  -- the lease, which the same caller can manufacture by calling claim.
  claimed_by  uuid references auth.users(id),

  sent_at     timestamptz,

  -- A row that exhausts its attempts must LEAVE the pending index. Without it a
  -- stuck row holds the one-pending-per-run slot forever, every later enqueue
  -- hits `on conflict do nothing`, and the run is un-enqueueable for life —
  -- silently, from a ten-minute vendor outage.
  failed_at   timestamptz,
  last_error  text,
  created_at  timestamptz not null default now(),

  -- 0049's composite FK on top of the plain one, so a row's tenant cannot
  -- disagree with its run's tenant.
  foreign key (org_id, run_id) references runs (org_id, id) on delete cascade,

  constraint chain_outbox_last_error_len
    check (last_error is null or char_length(last_error) <= 500),
  constraint chain_outbox_not_both
    check (not (sent_at is not null and failed_at is not null)),
  constraint chain_outbox_claim_pair
    check ((claimed_at is null) = (claimed_by is null))
);

create unique index chain_outbox_one_pending_idx
  on chain_outbox (run_id) where sent_at is null and failed_at is null;

-- The claim's predicate, whole — org_id included, or every claim walks unsent
-- rows across ALL orgs and heap-checks each.
create index chain_outbox_drain_idx
  on chain_outbox (org_id, created_at) where sent_at is null and failed_at is null;

create index chain_outbox_run_idx on chain_outbox (run_id, created_at desc);

alter table chain_outbox enable row level security;
alter table chain_outbox force  row level security;


-- -----------------------------------------------------------------------------
-- 4 — one policy, and the ABSENCE of three others is the mechanism
-- -----------------------------------------------------------------------------
--
-- 0004's pattern for permission_audit: readable, never writable by application
-- code. No INSERT, UPDATE or DELETE policy and no such grant, so the only
-- writers are the SECURITY DEFINER routines below.
--
-- PROJECT-SCOPED, not merely org-scoped. Every `runs` policy is scoped by
-- visible_project_ids() (0003), and 0051 carries it on run_events too. A pointer
-- is metadata about a run, so a senior assigned to one project must not read
-- pointers for runs in projects they cannot SELECT.
create policy sel on chain_outbox
  for select to authenticated
  using (
    exists (
      select 1 from runs r
       where r.id = chain_outbox.run_id
         and r.org_id = chain_outbox.org_id
         and r.project_id = any (visible_project_ids())
    )
  );

create policy chain_outbox_not_agent on chain_outbox
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

create policy chain_outbox_not_runner on chain_outbox
  as restrictive for all to authenticated
  using (not is_runner()) with check (not is_runner());

grant select on chain_outbox to authenticated;


-- -----------------------------------------------------------------------------
-- 5 — the trigger
-- -----------------------------------------------------------------------------
--
-- FOR EACH ROW, because the decision needs new.run_id and new.type. 0061 chose a
-- STATEMENT trigger for the opposite reason and that reasoning does not apply.
--
-- SECURITY DEFINER because §4 gives `authenticated` no INSERT on purpose.
create or replace function chain_outbox_enqueue()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_chain uuid;
  v_org   uuid;
begin
  /*
    ---------------------------------------------------------------------------
    AN AGENT'S EVENT NEVER ENQUEUES. THIS IS 0047's PROPERTY, RESTORED.
    ---------------------------------------------------------------------------

    `run_gates` has an agent cage with NO escape clause, and CLAUDE.md calls it
    the only one in the schema. `run_events` has one — 0001 line 677 reads
    `not is_agent() or (org_id = agent_org() and run_id = agent_run())`, and the
    second disjunct is TRUE for an agent acting on its own run. 0051's INSERT
    policy tests membership, clearance and project visibility, and never tests
    `type`.

    MEASURED 2026-08-19, not argued: a caged agent carrying full claims wrote a
    `gate.opened` row and this trigger produced a pointer. Without this check a
    caged driver can enqueue its own advance PAST A HUMAN GATE, which is the
    exact property 0047 exists to protect.

    (The measurement nearly read the other way. Counted from inside the agent's
    own session the pointer showed ZERO — the restrictive `not is_agent()` policy
    on chain_outbox hides the row from the session that caused it. Counted as
    postgres it was there. A refused read looks exactly like absence.)

    A gate is opened by a human, or it is not opened. So an event written while
    agent claims are present produces no pointer, whatever it says.

    THIS IS ANALYTICAL ENFORCEMENT, NOT STRUCTURAL, AND THAT IS A KNOWN DEBT.
    workflow-sdk.md §3 prefers a shape through which the wrong thing cannot be
    expressed, over a check that must be remembered. The structural answer is a
    dedicated signal table carrying 0047's cage verbatim, and it belongs beside
    `run_chains` in Phase 3 rather than as a table of its own now. Chosen
    deliberately 2026-08-19: close the hole today at the single writer, move it
    into the schema when there is a table to put it beside.
  */
  if is_agent() then
    return null;
  end if;

  if new.type not in ('gate.opened', 'gate.reopened') then
    return null;
  end if;

  select r.chain_id, r.org_id into v_chain, v_org
    from runs r where r.id = new.run_id;

  if v_chain is null then
    return null;
  end if;

  /*
    The org comes from the RUN, never from the event row, so a pointer's tenant
    is derived from the thing it points at.

    ON CONFLICT collapses a second pointer onto a pending one. That is safe
    because the message carries nothing — but it does mean a gate.reopened
    arriving while a gate_opened is pending keeps the OLDER reason. The drain
    reads `reason` only for logging; nothing branches on it. Recorded because the
    column's comment claims it is trustworthy and here it is approximate.
  */
  insert into chain_outbox (org_id, run_id, reason)
  values (
    v_org,
    new.run_id,
    case new.type when 'gate.opened' then 'gate_opened' else 'gate_reopened' end
  )
  on conflict (run_id) where sent_at is null and failed_at is null
  do nothing;

  return null;
end $$;

create trigger chain_outbox_on_event
  after insert on run_events
  for each row
  execute function chain_outbox_enqueue();


-- -----------------------------------------------------------------------------
-- 6 — the drain
-- -----------------------------------------------------------------------------
--
-- EVERY ONE OF THESE REFUSES A CAGED AGENT BY HAND. 0010's cage narrows the GUC
-- and leaves auth.uid() as the initiating user, so a SECURITY DEFINER function
-- NEVER evaluates the RESTRICTIVE policies in §4.
create or replace function chain_outbox_claim(p_limit int default 20)
returns table (out_id bigint, out_run_id uuid, out_org_id uuid, out_reason text, out_attempts int)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if is_agent() then
    raise exception 'a caged agent cannot drive the chain queue' using errcode = '42501';
  end if;
  if is_runner() then
    raise exception 'a runner cannot drive the chain queue' using errcode = '42501';
  end if;
  /*
    Fifty, not two hundred. A batch must finish inside the lease, and each row is
    an HTTP call to Inngest plus a round trip to mark it.
  */
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'claim limit must be between 1 and 50, got %', p_limit
      using errcode = '22023';
  end if;

  return query
  with claimable as (
    select c.id
      from chain_outbox c
      join runs r on r.id = c.run_id
     where c.sent_at is null
       and c.failed_at is null
       and (c.claimed_at is null or c.claimed_at < now() - karant_chain_outbox_lease())
       and c.attempts < karant_chain_outbox_max_attempts()
       and r.project_id = any (visible_project_ids())
       and karant_clearance(c.org_id) >= 20
     order by c.created_at
     limit p_limit
     for update of c skip locked
  )
  update chain_outbox o
     set claimed_at = now(),
         claimed_by = (select auth.uid()),
         attempts   = o.attempts + 1
    from claimable k
   where o.id = k.id
  returning o.id, o.run_id, o.org_id, o.reason, o.attempts;
end $$;

comment on function chain_outbox_claim(int) is
  'Lease pointers for sending. Increments attempts AT CLAIM, not at reap: a send '
  'that hangs and is reaped must not be free.';

-- Only the holder of a LIVE claim may resolve it, in either direction.
create or replace function chain_outbox_mark_sent(p_id bigint)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_n int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if is_agent() or is_runner() then
    raise exception 'not permitted to mark chain pointers' using errcode = '42501';
  end if;

  update chain_outbox o
     set sent_at = now(), last_error = null
   where o.id = p_id
     and o.sent_at is null
     and o.failed_at is null
     and o.claimed_by = (select auth.uid())
     and o.claimed_at >= now() - karant_chain_outbox_lease()
     and karant_clearance(o.org_id) >= 20;

  get diagnostics v_n = row_count;
  return v_n = 1;
end $$;

create or replace function chain_outbox_mark_error(p_id bigint, p_error text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_n int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if is_agent() or is_runner() then
    raise exception 'not permitted to mark chain pointers' using errcode = '42501';
  end if;

  /*
    Same live-claim predicate as mark_sent. Without it any clearance-20 member
    could clear another drain's in-flight claim by guessing a sequential id,
    forcing an immediate re-claim and a duplicate send.

    At the ceiling the row is marked failed_at and LEAVES the pending index, so
    the run can be enqueued again.
  */
  update chain_outbox o
     set last_error = left(coalesce(p_error, 'unknown'), 500),
         claimed_at = null,
         claimed_by = null,
         failed_at  = case when o.attempts >= karant_chain_outbox_max_attempts()
                           then now() else null end
   where o.id = p_id
     and o.sent_at is null
     and o.failed_at is null
     and o.claimed_by = (select auth.uid())
     and o.claimed_at >= now() - karant_chain_outbox_lease()
     and karant_clearance(o.org_id) >= 20;

  get diagnostics v_n = row_count;
  return v_n = 1;
end $$;


-- -----------------------------------------------------------------------------
-- 7 — TWO reapers, because they cannot see each other's failures
-- -----------------------------------------------------------------------------
create or replace function reap_stale_chain_outbox(p_limit int default 100)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_n int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if is_agent() or is_runner() then
    raise exception 'not permitted to reap chain pointers' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'reap limit must be between 1 and 1000, got %', p_limit
      using errcode = '22023';
  end if;

  with stale as (
    select o.id, o.attempts from chain_outbox o
      join runs r on r.id = o.run_id
     where o.sent_at is null
       and o.failed_at is null
       and o.claimed_at is not null
       and o.claimed_at < now() - karant_chain_outbox_lease()
       and r.project_id = any (visible_project_ids())
       and karant_clearance(o.org_id) >= 20
     order by o.claimed_at
     limit p_limit
     for update of o skip locked
  )
  /*
    THE CEILING IS APPLIED HERE TOO, AND THAT IS THE WHOLE POINT.

    A drain killed between send and mark never calls mark_error, so without this
    a row reaches attempts = ceiling with claimed_at cleared and failed_at NULL:
    claim excludes it, this reaper's predicate excludes it, mark_error is
    unreachable because only claim hands out ids — and it holds the
    one-pending-per-run slot forever. That is precisely the scenario Phase 2
    makes a gating canary.
  */
  update chain_outbox o
     set claimed_at = null,
         claimed_by = null,
         failed_at  = case when s.attempts >= karant_chain_outbox_max_attempts()
                           then now() else null end,
         last_error = case when s.attempts >= karant_chain_outbox_max_attempts()
                           then 'Lease expired at the attempt ceiling after '
                                || s.attempts || ' claims with no result.'
                           else coalesce(o.last_error,
                                'A previous send did not finish and the claim expired.') end
    from stale s where o.id = s.id;

  get diagnostics v_n = row_count;
  return v_n;
end $$;

comment on function reap_stale_chain_outbox(int) is
  'Takes back pointers whose lease expired, and retires those at the attempt '
  'ceiling. Does NOT increment attempts — the claim already did.';

-- The one that looks at `runs` rather than at the queue.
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
  /*
    THIS IS THE ONLY FUNCTION HERE THAT CREATES WORK, and the first draft
    validated neither parameter while both its siblings validated theirs. A null
    p_limit is LIMIT ALL, three lines under a comment headed BOUNDED.
  */
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'reap limit must be between 1 and 1000, got %', p_limit
      using errcode = '22023';
  end if;
  if p_idle is null or p_idle < interval '5 minutes' then
    raise exception 'reap idle threshold must be at least five minutes, got %', p_idle
      using errcode = '22023';
  end if;

  /*
    THE DISCRIMINATOR IS A GATE EVENT NEWER THAN THE LAST POINTER.

    Not idleness, and not status. A chain sitting at a gate for three weeks is
    the NORMAL steady state — CHAINS.md §1.4 — so a reaper keyed on "blocked_ask
    and nothing pending" would re-enqueue every waiting chain on every pass, and
    §1.4's claim that a held gate "consumes nothing anywhere" would be false.

    A person opened a gate and no pointer followed is the actual fault, and it
    is exactly what this asks.

    NOT runs.last_event_at. That column is written only by the V1 Factory; V2
    never touches it and no trigger maintains it, so for a chained run it is
    frozen at insert by 0001's `default now()` and any predicate on it degenerates
    to "created a while ago" — true forever. Verified 2026-08-19. run_events is
    the table this migration already proves is written.
  */
  with orphan as (
    select r.id as run_id, r.org_id
      from runs r
     where r.chain_id is not null
       and r.status in ('queued', 'running', 'blocked_ask')
       and r.project_id = any (visible_project_ids())
       and karant_clearance(r.org_id) >= 20
       -- a person acted, more recently than any pointer we ever wrote
       and exists (
         select 1 from run_events e
          where e.run_id = r.id
            and e.type in ('gate.opened', 'gate.reopened')
            and e.ts > coalesce(
                  (select max(c.created_at) from chain_outbox c where c.run_id = r.id),
                  '-infinity'::timestamptz)
       )
       -- nothing pending, and nothing written so recently it may still be in flight
       and not exists (
         select 1 from chain_outbox c
          where c.run_id = r.id
            and ( (c.sent_at is null and c.failed_at is null)
                  or c.created_at > now() - p_idle )
       )
       /*
         AND THE CEILING IS NOT LAUNDERED. A failed pointer leaves the pending
         index by design, which would otherwise make this reaper write a fresh
         one with attempts = 0 on the very next pass — retrying an undeliverable
         destination forever, five sends at a time.
       */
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
  'Sees what the lease reaper cannot: a person opened a gate and no pointer '
  'followed. inngest.send() resolving does not mean the function ran — a wrong '
  'signing key or Vercel Deployment Protection both succeed silently — and a row '
  'marked sent has left every other predicate.';


-- -----------------------------------------------------------------------------
-- 8 — lock down
-- -----------------------------------------------------------------------------
-- 0011: ALTER DEFAULT PRIVILEGES does not stop a new function carrying the
-- built-in PUBLIC EXECUTE grant on this database. Called AFTER every routine
-- above is created, and the grants below are issued after it on purpose —
-- lock_down revokes from PUBLIC, and these name a role.
select karant_lock_down_routines();

grant execute on function chain_outbox_claim(int)               to authenticated;
grant execute on function chain_outbox_mark_sent(bigint)        to authenticated;
grant execute on function chain_outbox_mark_error(bigint, text) to authenticated;
grant execute on function reap_stale_chain_outbox(int)          to authenticated;
grant execute on function reap_orphaned_chains(interval, int)   to authenticated;
grant execute on function karant_chain_outbox_lease()           to authenticated;
grant execute on function karant_chain_outbox_max_attempts()    to authenticated;
