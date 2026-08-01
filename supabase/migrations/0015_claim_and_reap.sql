-- ============================================================================
-- 0015 — CLAIM-AND-COMMIT, AND THE REAPER
--
-- S3 item 8. PHASE-1 §4.2.
--
-- ----------------------------------------------------------------------------
-- WHY THE CLAIM IS ITS OWN TRANSACTION
-- ----------------------------------------------------------------------------
--
-- §4.2: "Claim and COMMIT before doing work — never hold a transaction open
-- across a call to Azure, Cloudflare or R2."
--
-- Extraction fetches an object from R2 and may later call a vendor. Those take
-- seconds. A transaction held open across them pins a connection out of a pool
-- Supabase sizes for short queries, and one slow vendor turns into every other
-- request queueing behind it. Claiming in one statement and committing means
-- the row is marked taken and the connection is returned before any network
-- call begins.
--
-- `for update skip locked` is what makes two concurrent drains safe: the second
-- steps over the row the first has locked instead of blocking on it. Vercel
-- documents cron delivery as best-effort in BOTH directions — a run can be
-- skipped silently or fired twice — so concurrent drains are the normal case,
-- not an edge one.
--
-- ----------------------------------------------------------------------------
-- THE LEASE, AND A DELIBERATE DEVIATION FROM THE SPEC'S FIELD NAME
-- ----------------------------------------------------------------------------
--
-- §4.2 says `lease_expires_at`. `documents` already carries `claimed_at`
-- (0001), and a fixed lease interval measured from it is the same mechanism
-- with one fewer column. Adding a column to `0001` would mean altering a
-- migration CLAUDE.md freezes, for no behaviour that `claimed_at + interval`
-- does not already give.
--
-- The consequence to know: the lease length is a CONSTANT here rather than
-- per-row. If a future step legitimately needs longer than the lease — Azure DI
-- polling in S4 is the candidate — that step needs its own lease length, and
-- this is where that decision goes.
--
-- ----------------------------------------------------------------------------
-- WHY THE REAPER LIVES HERE AND NOT IN A CRON JOB
-- ----------------------------------------------------------------------------
--
-- §4.2 puts "a reaper in the same route". That is not only tidiness — it
-- resolves an identity problem that has no good answer otherwise.
--
-- Every writer in this schema is keyed on `auth.uid()`, and `service_role` is
-- banned because it carries BYPASSRLS. A standalone cron reaper would have no
-- signed-in user and therefore no principal it could legitimately act as.
-- Running the reaper as the FIRST STEP of a drain a real user triggered means
-- it inherits that user's identity and their visible projects, and needs no new
-- credential at all.
-- ============================================================================


-- How long a claim is honoured before another drain may take the row back.
-- Comfortably longer than the ~240 s drain budget in §4.2, so a slow-but-alive
-- worker is never reaped out from under itself.
create or replace function karant_extraction_lease()
returns interval language sql immutable as $$ select interval '10 minutes' $$;

-- After this many failed attempts a document stops being retried. Without a
-- ceiling, a permanently malformed file is claimed, fails, and is reclaimed on
-- every drain forever — burning the whole budget on a file that will never
-- succeed while real work waits behind it.
create or replace function karant_max_attempts()
returns int language sql immutable as $$ select 5 $$;


-- ----------------------------------------------------------------------------
-- The reaper. Returns how many stale claims it released.
-- ----------------------------------------------------------------------------

create or replace function reap_stale_claims()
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

  /*
    Scoped to what the caller can see. A reaper that reset every stuck row in
    the database would be a cross-tenant write dressed as maintenance — and
    because this is SECURITY DEFINER, RLS would not have stopped it.

    `attempts` increments on reap, because a row whose worker died IS an
    attempt. Without that, a document that reliably kills its worker is
    reclaimed forever and never reaches the attempt ceiling.
  */
  with stale as (
    select id from documents
     where status = 'extracting'
       and claimed_at is not null
       and claimed_at < now() - karant_extraction_lease()
       and project_id = any(visible_project_ids())
     for update skip locked
  )
  update documents d
     set status     = case
                        when d.attempts + 1 >= karant_max_attempts() then 'failed'
                        else 'pending'
                      end,
         attempts   = d.attempts + 1,
         claimed_at = null,
         last_error = case
                        when d.attempts + 1 >= karant_max_attempts()
                        then 'Extraction did not finish after ' || karant_max_attempts() || ' attempts.'
                        else 'A previous extraction did not finish and the claim expired.'
                      end
    from stale
   where d.id = stale.id;

  get diagnostics v_reaped = row_count;
  return v_reaped;
end $$;

grant execute on function reap_stale_claims() to authenticated;


-- ----------------------------------------------------------------------------
-- Claim exactly one document, or return null when there is nothing to do.
-- ----------------------------------------------------------------------------

create or replace function claim_next_document(p_project_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent reads the corpus; it does not build it.
  if is_agent() then
    raise exception 'an agent principal cannot claim extraction work' using errcode = '42501';
  end if;

  /*
    `skip locked` is the whole point. Two drains running at once — which Vercel
    makes normal, not exceptional — must take DIFFERENT rows rather than one
    waiting on the other's lock. Without it a second invocation blocks for the
    duration of the first one's transaction and then does the same work.

    Oldest first, so a project does not starve behind a newer upload.
  */
  select d.id into v_id
    from documents d
   where d.status = 'pending'
     and d.attempts < karant_max_attempts()
     and d.source_type <> 'manual'          -- manual entries are already chunked
     and d.storage_key is not null
     and d.project_id = any(visible_project_ids())
     and (p_project_id is null or d.project_id = p_project_id)
   order by d.created_at
   for update skip locked
   limit 1;

  if v_id is null then
    return null;
  end if;

  update documents
     set status = 'extracting', claimed_at = now()
   where id = v_id;

  return v_id;
end $$;

grant execute on function claim_next_document(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- What is left to do, for the UI and for deciding whether to drain again.
-- ----------------------------------------------------------------------------

create or replace function extraction_backlog(p_project_id uuid default null)
returns table (pending int, extracting int, failed int, chunked int, embedded int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    count(*) filter (where status = 'pending')::int,
    count(*) filter (where status = 'extracting')::int,
    count(*) filter (where status = 'failed')::int,
    count(*) filter (where status = 'chunked')::int,
    count(*) filter (where status = 'embedded')::int
  from documents
  where project_id = any(visible_project_ids())
    and (p_project_id is null or project_id = p_project_id);
$$;

grant execute on function extraction_backlog(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- Prove it, in the same transaction.
-- ----------------------------------------------------------------------------

do $$
begin
  for i in 1..4 loop
    if to_regprocedure((array[
      'claim_next_document(uuid)',
      'reap_stale_claims()',
      'extraction_backlog(uuid)',
      'karant_extraction_lease()'
    ])[i]) is null then
      raise exception '0015 failed: a required routine was not created';
    end if;
  end loop;

  -- The lease must outlast the drain budget, or a healthy worker gets reaped
  -- mid-file and its work is redone every time.
  if karant_extraction_lease() <= interval '240 seconds' then
    raise exception '0015 failed: the lease (%) is not longer than the 240s drain budget',
      karant_extraction_lease();
  end if;

  raise notice '0015 verified: claim, reap and backlog present; lease % > 240s drain budget',
    karant_extraction_lease();
end $$;


-- CLAUDE.md: any migration that creates a routine ends with this.
select karant_lock_down_routines();
