/*
  =============================================================================
  0059 — THE RUNNER'S LOG, AND WHO GETS TO NAME IT
  =============================================================================

  `runner_jobs.log_key` has existed since 0049 and nothing has ever written it.
  The reference runner captures the container's stdout and stderr and then
  throws them away — `p_log_key: null` on every post — so a job that failed
  reported an exit code and no reason, and there was nothing for a log panel to
  render.

  -----------------------------------------------------------------------------
  THE RUNNER MUST NOT CHOOSE THE KEY, AND 0049 LET IT
  -----------------------------------------------------------------------------

  `runner_post_result(p_job_id, p_state, p_summary, p_log_key, p_results)`
  wrote `log_key = p_log_key` verbatim. The key is later read back by the app
  and turned into a presigned GET, so a runner that posted

      p_log_key => 'workflow-output/<another org>/<their run>/secret.txt'

  would have Karant sign that object and render it to a person, inside the
  interface, labelled as this job's log. A runner is a machine on somebody
  else's premises running model-written code; it is exactly the principal that
  must not be able to point a read at an arbitrary object.

  So the key is DERIVED HERE, from the job's own org and run, and the runner is
  told what it is rather than asked. `runner_job_log()` mirrors 0052's
  `runner_job_source()`: same guard — the job is CLAIMED, by a live runner
  belonging to this caller — and it reserves the key on the row in the same
  statement that returns it.

  `runner_post_result` no longer writes `log_key` at all. The parameter stays on
  the signature so existing callers keep working, and is now ignored; the
  comment on the function says so, because a parameter that silently does
  nothing is worse than one that was removed.

  -----------------------------------------------------------------------------
  THE PREFIX IS ITS OWN, AND IT IS NOT `workflow-output/`
  -----------------------------------------------------------------------------

  R2 has no row-level security. The prefix is the only boundary there is, and a
  log is written by a principal that may not read anything else — so it gets a
  namespace nothing else writes to. A leak in either direction is then a leak
  between two prefixes rather than inside one.

  Nothing here creates a table. `karant_lock_down_routines()` at the end,
  because it creates a routine and 0011 measured that a new function carries
  the built-in PUBLIC EXECUTE grant on this database.
*/

create or replace function runner_job_log(p_job_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org uuid;
  v_run uuid;
  v_key text;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  /* The same cage 0052 puts on the source archive. An agent principal has no
     business here either — it reads the corpus; it does not build. */
  if is_agent() then
    raise exception 'an agent principal cannot reserve a runner log' using errcode = '42501';
  end if;

  /* CLAIMED, by a live runner belonging to this caller. A queued job has been
     handed to nobody and a finished one is over — neither may reserve a key. */
  select j.org_id, j.run_id into v_org, v_run
    from runner_jobs j
    join runners r on r.id = j.runner_id
   where j.id = p_job_id
     and j.state = 'claimed'
     and r.user_id = (select auth.uid())
     and r.revoked_at is null;

  if v_run is null then
    raise exception 'no claimed job % for this principal', p_job_id using errcode = '42501';
  end if;

  /* Derived, never supplied. Every component comes off the row. */
  v_key := 'runner-log/' || v_org::text || '/' || v_run::text || '/' || p_job_id::text || '.log';

  update runner_jobs set log_key = v_key where id = p_job_id;

  return v_key;
end $$;

revoke all on function runner_job_log(uuid) from public;
grant execute on function runner_job_log(uuid) to authenticated;

comment on function runner_job_log(uuid) is
  'Reserve and return the object key for a claimed job''s log, for '
  '/api/runner/log to sign a PUT against. The key is DERIVED from the job''s '
  'own org and run so a runner cannot name an object it should not reach.';


/*
  ---------------------------------------------------------------------------
  AND `runner_post_result` STOPS WRITING IT
  ---------------------------------------------------------------------------

  Identical to 0049 apart from the `log_key` assignment, which is gone. The
  parameter is kept so the existing daemon and `runner-checks` continue to
  call it unchanged.
*/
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

  /* `log_key` is NOT set from p_log_key. Only runner_job_log() writes it, and
     it derives the key rather than accepting one. See this migration's header. */
  update runner_jobs
     set state = p_state, summary = p_summary, ended_at = now()
   where id = p_job_id;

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

comment on function runner_post_result(uuid, text, jsonb, text, jsonb) is
  'Report a claimed job as done or failed. p_log_key is IGNORED as of 0059 — '
  'the log key is derived and reserved by runner_job_log() so a runner cannot '
  'point Karant at an object it should not read.';

select karant_lock_down_routines();
