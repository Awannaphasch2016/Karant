-- ============================================================================
-- 0052 — HANDING A RUNNER ITS ONE ARCHIVE
--
-- `docs/spec/RUNNER.md` §6: the runner receives a job id, a signed URL to ONE
-- archive, and somewhere to put a log. Nothing else. Not the corpus, not a
-- Supabase key, not an R2 key, not a model key.
--
-- ----------------------------------------------------------------------------
-- WHY THIS IS A FUNCTION AND A ROUTE, NOT JUST A FUNCTION
-- ----------------------------------------------------------------------------
--
-- Postgres cannot presign an R2 URL: the credentials are not in the database
-- and must not be. So the shape is
--
--   runner_job_source(job)  →  the object key, IF the caller's runner claimed
--                              that job. Authorisation, in the database.
--   /api/runner/source      →  turns that key into a short-lived signed GET.
--                              Signing, on the server, with keys the runner
--                              never sees.
--
-- Splitting it that way means the route holds no policy of its own. It asks the
-- database "may this principal have this job's source?" and the database
-- answers with a key or an exception — the route cannot be talked into
-- widening it, because it has nothing to widen.
--
-- SECURITY DEFINER for the reason set out in 0049: a runner's member is
-- `junior` with no project assignments, so it cannot see `runner_jobs` through
-- RLS at all. That is the ceiling working, and it is why every path a runner
-- takes re-asserts the check itself.
-- ============================================================================

create or replace function runner_job_source(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_key text;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent reads the corpus; it does not execute. Same rule as 0015 and 0049.
  if is_agent() then
    raise exception 'an agent principal cannot fetch runner sources' using errcode = '42501';
  end if;

  /*
    CLAIMED, by a LIVE runner, belonging to THIS principal. All three matter:

      claimed  — a queued job has not been handed to anybody, and a finished one
                 has no more work to do. Either way there is nothing to fetch.
      live     — revocation must reach a machine nobody can walk over to, and
                 the archive is the only thing that machine still wants.
      this one — holding one runner's token must not fetch another's work.
  */
  select j.source_key into v_key
    from runner_jobs j
    join runners r on r.id = j.runner_id
   where j.id = p_job_id
     and j.state = 'claimed'
     and r.user_id = (select auth.uid())
     and r.revoked_at is null;

  if v_key is null then
    raise exception 'no claimed job % for this principal', p_job_id using errcode = '42501';
  end if;

  return v_key;
end $$;

revoke all on function runner_job_source(uuid) from public;
grant execute on function runner_job_source(uuid) to authenticated;

comment on function runner_job_source(uuid) is
  'The object key of a claimed job''s archive, for /api/runner/source to sign. '
  'Authorisation lives here so the route holds no policy it could be talked '
  'into widening. docs/spec/RUNNER.md §6.';

select karant_lock_down_routines();
