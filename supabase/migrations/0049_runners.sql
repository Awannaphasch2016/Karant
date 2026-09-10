-- ============================================================================
-- 0049 — RUNNERS AND THE JOB QUEUE
--
-- `docs/spec/RUNNER.md` step 2. The half that lets Karant learn whether generated
-- code runs, WITHOUT running it: a machine the customer operates claims a job,
-- executes it somewhere Karant cannot see, and posts back what happened.
--
--   runners       a revocable credential, the same shape as mcp_connections
--   runner_jobs   the queue, the same shape as claim_next_document's
--   is_runner()   the cage, the same shape as is_agent()
--
-- Nothing here executes anything. Karant still cannot run code; it records what
-- a runner it does not control reported, names the runner, and never launders
-- that into a claim of its own (RUNNER.md §2, §7).
--
-- ----------------------------------------------------------------------------
-- THE SECURITY STORY, WHICH IS TWO THINGS AND NOT ONE
-- ----------------------------------------------------------------------------
--
-- 1. THE CEILING. A runner signs in as a purpose-made org member with role
--    `junior` and NO project assignments, so `visible_project_ids()` returns
--    `{}` for it. Every corpus policy in 0001–0005 therefore yields nothing
--    EVEN IF THE CAGE IS NEVER ENGAGED. That is what makes this safe.
--
-- 2. THE CAGE. `is_runner()` reads a transaction-local GUC, exactly as
--    `is_agent()` does (0010), and every policy referencing it is RESTRICTIVE —
--    `not is_runner() or <narrower>`. Nothing anywhere grants a right because
--    `is_runner()` is TRUE, so a forged GUC costs its forger access and cannot
--    buy any. The cage narrows; it is not the floor.
--
-- Getting those two the wrong way round would produce a design where forging a
-- claim is an escalation. It is worth restating in any migration that touches
-- this: THE GUC ONLY EVER SUBTRACTS.
--
-- ----------------------------------------------------------------------------
-- WHY THE RUNNER REACHES ITS WORK THROUGH DEFINERS
-- ----------------------------------------------------------------------------
--
-- Because of the ceiling. A runner cannot see the run its job belongs to — that
-- is the point — so it cannot reach `runner_jobs` or `run_tests` through RLS at
-- all. `runner_claim_job` and `runner_post_result` are SECURITY DEFINER and
-- re-assert what the policies would have said, the same deliberate hole
-- `write_test_cases` opens in 0022 and for the same reason.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. runners — a credential, revocable, that fails closed
--
-- `refresh_token` is the secret. 0041 is the migration that learned what
-- happens when a table-level SELECT grant sits over a column-level REVOKE: the
-- revoke does NOTHING, and a live credential was readable through PostgREST
-- until `has_column_privilege()` was actually asked. So this table is never
-- granted table-level SELECT — the readable columns are enumerated, and the
-- secret is excluded by never being included.
-- ----------------------------------------------------------------------------

create table runners (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references orgs(id) on delete cascade,
  label         text not null check (length(label) between 1 and 80),

  /* The purpose-made member this runner signs in as. See the header: role
     `junior`, no project assignments, so the corpus is unreachable. */
  user_id       uuid not null references auth.users(id) on delete cascade,
  refresh_token text not null,

  /* Which transport this is. `self_hosted` is the default and the one that
     needs no disclosure; `sandbox` is a third party and is gated on an
     acknowledgement at DISPATCH, not only at registration (RUNNER.md §11). */
  transport     text not null default 'self_hosted'
                check (transport in ('self_hosted', 'sandbox')),

  registered_by uuid references auth.users(id),
  last_seen_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);

create index runners_org_idx on runners (org_id) where revoked_at is null;


-- ----------------------------------------------------------------------------
-- 2. runner_jobs — the queue
--
-- Deliberately the same shape as `documents`' claim in 0015: `for update skip
-- locked`, oldest first, an attempt ceiling, `claimed_at`, and a reaper. That
-- queue has been exercised against a 56-document corpus; this one has not been
-- exercised at all, which is exactly why it should not be a new design.
--
-- `summary` is capped like `run_events.payload`. A test suite produces
-- megabytes and Realtime caps a change payload at 1024 KB on every plan, so the
-- full log goes to R2 and only a verdict rides in the row.
-- ----------------------------------------------------------------------------

create table runner_jobs (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs(id) on delete cascade,
  run_id      uuid not null references runs(id) on delete cascade,
  runner_id   uuid references runners(id) on delete set null,

  state       text not null default 'queued'
              check (state in ('queued','claimed','done','failed','abandoned')),

  /* The factory's archive — the ONLY thing that crosses to the runner.
     The corpus never does (RUNNER.md §6), and that single rule is what closes
     the NDA question for the sandbox transport. */
  source_key  text collate "C" not null,

  attempts    int not null default 0,
  claimed_at  timestamptz,
  summary     jsonb not null default '{}'::jsonb,
  log_key     text collate "C",
  last_error  text,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz,

  constraint runner_jobs_summary_small check (pg_column_size(summary) < 8192),
  foreign key (org_id, run_id) references runs (org_id, id) on delete cascade
);

create index runner_jobs_queue_idx on runner_jobs (created_at) where state = 'queued';
create index runner_jobs_run_idx on runner_jobs (run_id, created_at desc);


-- ----------------------------------------------------------------------------
-- 3. is_runner() — the cage
--
-- Its own `SET search_path`, because 0044 measured what happens without one: a
-- `LANGUAGE sql` helper gets INLINED into the caller and its unqualified calls
-- are then parsed in the CALLER's search_path, failing with an error that names
-- a function nobody wrote a line about. `is_agent()` lost an afternoon to that
-- in 0042. This one is born with the clause.
-- ----------------------------------------------------------------------------

create or replace function karant_runner_id()
returns uuid
language sql stable
set search_path = public, pg_temp
as $$
  select nullif(karant_claims() ->> 'runner_id', '')::uuid;
$$;

create or replace function is_runner()
returns boolean
language sql stable
set search_path = public, pg_temp
as $$
  select karant_runner_id() is not null;
$$;

revoke all on function karant_runner_id() from public;
revoke all on function is_runner() from public;
grant execute on function karant_runner_id() to authenticated;
grant execute on function is_runner() to authenticated;


-- ----------------------------------------------------------------------------
-- 4. RLS
-- ----------------------------------------------------------------------------

alter table runners     enable row level security;
alter table runners     force  row level security;
alter table runner_jobs enable row level security;
alter table runner_jobs force  row level security;

/* Registering a runner is an administrative act: it creates a credential that
   executes code on a machine. Admin and owner, the same bar 0004 sets for
   changing what people may do. */
create policy runners_sel on runners
  for select to authenticated
  using (can_manage_permissions(org_id));

create policy runners_ins on runners
  for insert to authenticated
  with check (can_manage_permissions(org_id) and registered_by = (select auth.uid()));

/* Revoking is an UPDATE of `revoked_at`, and the column grant below is what
   keeps it to that — the token cannot be rewritten through this policy. */
create policy runners_upd on runners
  for update to authenticated
  using (can_manage_permissions(org_id))
  with check (can_manage_permissions(org_id));

create policy runners_del on runners
  for delete to authenticated
  using (can_manage_permissions(org_id));

/*
  A RUNNER MAY NOT READ THE RUNNERS TABLE AT ALL — not even its own row.

  Unconditional, like `run_gates`' cage in 0047 and unlike the run-scoped cages
  elsewhere. A runner executes code that a model wrote; if that code ever
  reaches a database session, the one thing it must not find is the list of
  credentials that reach other machines.
*/
create policy runners_not_runner on runners
  as restrictive for all to authenticated
  using (not is_runner()) with check (not is_runner());

create policy runners_not_agent on runners
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

/* People see the jobs belonging to runs they can already see. The runner does
   NOT reach its work this way — see the definers below. */
create policy runner_jobs_sel on runner_jobs
  for select to authenticated
  using (exists (
    select 1 from runs r
    where r.id = runner_jobs.run_id
      and r.project_id = any(visible_project_ids())
  ));

create policy runner_jobs_ins on runner_jobs
  for insert to authenticated
  with check (
    is_org_member(org_id)
    and karant_clearance(org_id) >= 20
    and created_by = (select auth.uid())
    and exists (
      select 1 from runs r
      where r.id = runner_jobs.run_id
        and r.org_id = runner_jobs.org_id
        and r.project_id = any(visible_project_ids())
    )
  );

/*
  NO UPDATE POLICY FOR PEOPLE, and that is the point of the queue.

  A job's state is written by `runner_claim_job` and `runner_post_result`, which
  are the only things that may say a job was claimed or what it produced. If a
  person could set `state = 'done'` and write a summary, "14 tests passed" would
  become a sentence anybody could type — and §7's whole discipline is that a
  result names who executed it.
*/

create policy runner_jobs_not_runner on runner_jobs
  as restrictive for all to authenticated
  using (not is_runner()) with check (not is_runner());

create policy runner_jobs_not_agent on runner_jobs
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

/* Enumerated, never table-level: `refresh_token` is excluded by never being
   included. 0041. */
grant select (id, org_id, label, user_id, transport, registered_by,
              last_seen_at, revoked_at, created_at)
  on runners to authenticated;
grant insert (org_id, label, user_id, refresh_token, transport, registered_by)
  on runners to authenticated;
grant update (label, revoked_at) on runners to authenticated;
grant delete on runners to authenticated;

grant select, insert on runner_jobs to authenticated;


-- ----------------------------------------------------------------------------
-- 5. runner_claim_job — `for update skip locked`, copied from 0015
--
-- A RUNNER BUILDS; IT DOES NOT READ. The mirror image of the line in
-- `claim_next_document`: "an agent reads the corpus; it does not build it".
-- An agent principal is refused here outright.
-- ----------------------------------------------------------------------------

create or replace function runner_claim_job(p_runner_id uuid)
returns table (job_id uuid, run_id uuid, org_id uuid, source_key text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org uuid;
  v_job uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent reads the corpus; it does not execute. Same rule as 0015.
  if is_agent() then
    raise exception 'an agent principal cannot claim runner work' using errcode = '42501';
  end if;

  /*
    The caller must BE this runner. `p_runner_id` is not trusted: it is checked
    against the signed-in user the credential belongs to, so holding one
    runner's token cannot claim another runner's jobs.
  */
  select r.org_id into v_org
    from runners r
   where r.id = p_runner_id
     and r.user_id = (select auth.uid())
     and r.revoked_at is null;

  if v_org is null then
    raise exception 'no live runner for this principal' using errcode = '42501';
  end if;

  /*
    `skip locked` is the whole point: two runners must take DIFFERENT jobs
    rather than one waiting on the other's lock. Oldest first, so a run does not
    starve behind a newer one. Attempts bounded by the same
    `karant_max_attempts()` the ingest queue uses — five.
  */
  select j.id into v_job
    from runner_jobs j
   where j.state = 'queued'
     and j.org_id = v_org
     and j.attempts < karant_max_attempts()
   order by j.created_at
   for update skip locked
   limit 1;

  if v_job is null then
    return;
  end if;

  update runner_jobs
     set state = 'claimed', runner_id = p_runner_id, claimed_at = now()
   where id = v_job;

  update runners set last_seen_at = now() where id = p_runner_id;

  return query
    select j.id, j.run_id, j.org_id, j.source_key
      from runner_jobs j where j.id = v_job;
end $$;

revoke all on function runner_claim_job(uuid) from public;
grant execute on function runner_claim_job(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 6. runner_post_result — the only way a verdict is written
--
-- `p_results` is `[{ref, result, output}]` against `run_tests.ref`. The verdict
-- vocabulary is `run_tests.result`'s own CHECK, so a runner cannot invent a
-- sixth state.
--
-- WHAT THIS DELIBERATELY DOES NOT DO: it does not decide whether the run
-- passed. It records what a machine reported, per test, and the interface says
-- WHO reported it. Karant did not run anything and must not speak as though it
-- had (RUNNER.md §7).
-- ----------------------------------------------------------------------------

create or replace function runner_post_result(
  p_job_id  uuid,
  p_state   text,
  p_summary jsonb default '{}'::jsonb,
  p_log_key text default null,
  p_results jsonb default '[]'::jsonb
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_run     uuid;
  v_label   text;
  v_written int := 0;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_state not in ('done','failed') then
    raise exception 'a runner may only report done or failed' using errcode = '22023';
  end if;

  /* The job must be CLAIMED BY a live runner belonging to this principal.
     Posting a result for a job you did not claim is refused. */
  select j.run_id, r.label into v_run, v_label
    from runner_jobs j
    join runners r on r.id = j.runner_id
   where j.id = p_job_id
     and j.state = 'claimed'
     and r.user_id = (select auth.uid())
     and r.revoked_at is null;

  if v_run is null then
    raise exception 'no claimed job % for this principal', p_job_id using errcode = '42501';
  end if;

  update runner_jobs
     set state = p_state, summary = p_summary, log_key = p_log_key, ended_at = now()
   where id = p_job_id;

  /*
    Only tests that already exist for this run are updated. A runner naming a
    ref nobody generated is ignored rather than inserted: the chain runs clause
    -> requirement -> test -> verdict, and a verdict arriving with no test above
    it would break it while still counting in every total.
  */
  update run_tests t
     set result         = x.result,
         ran_at         = now(),
         ran_by         = v_label,
         output_excerpt = left(x.output, 4000)
    from jsonb_to_recordset(p_results) as x(ref text, result text, output text)
   where t.run_id = v_run
     and t.ref = x.ref
     and x.result in ('pass','fail','blocked','not_run','unknown');

  get diagnostics v_written = row_count;
  return v_written;
end $$;

revoke all on function runner_post_result(uuid, text, jsonb, text, jsonb) from public;
grant execute on function runner_post_result(uuid, text, jsonb, text, jsonb) to authenticated;


-- ----------------------------------------------------------------------------
-- 7. The reaper — a runner that died holding a job
--
-- Same shape as `reap_stale_claims` (0015): release the claim, count the
-- attempt, fail at the ceiling. A job stuck in `claimed` forever is a run that
-- waits forever, and nothing about "the runner is offline" is visible from here
-- except the clock.
-- ----------------------------------------------------------------------------

create or replace function reap_stale_runner_jobs()
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_reaped int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  with stale as (
    select j.id from runner_jobs j
     where j.state = 'claimed'
       and j.claimed_at < now() - interval '20 minutes'
       and j.org_id in (select org_id from org_members where user_id = (select auth.uid()))
     for update skip locked
  )
  update runner_jobs j
     set state      = case when j.attempts + 1 >= karant_max_attempts() then 'failed' else 'queued' end,
         attempts   = j.attempts + 1,
         claimed_at = null,
         runner_id  = null,
         last_error = 'the runner stopped reporting'
    from stale
   where j.id = stale.id;

  get diagnostics v_reaped = row_count;
  return v_reaped;
end $$;

revoke all on function reap_stale_runner_jobs() from public;
grant execute on function reap_stale_runner_jobs() to authenticated;


comment on table runners is
  'A machine that executes generated code, somewhere Karant cannot see. Its '
  'underlying member has role junior and no project assignments, so the corpus '
  'is unreachable even if the cage is never engaged. docs/spec/RUNNER.md.';

comment on table runner_jobs is
  'The queue. Claimed with `for update skip locked`, copied from 0015. Only '
  'runner_claim_job and runner_post_result may write a state — a person typing '
  '"done" would make "14 tests passed" a sentence anybody could write.';


-- ----------------------------------------------------------------------------
-- Mandatory. ALTER DEFAULT PRIVILEGES does not stop a newly created function
-- carrying the built-in PUBLIC EXECUTE grant on this database — measured twice,
-- recorded in 0011's header. db-checks check 7 fails if this is forgotten.
-- ----------------------------------------------------------------------------

select karant_lock_down_routines();
