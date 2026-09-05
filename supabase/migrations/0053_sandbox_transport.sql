-- ============================================================================
-- 0053 — THE SANDBOX TRANSPORT, BEHIND AN ACKNOWLEDGEMENT
--
-- `docs/spec/RUNNER.md` §11 and step 4. A managed sandbox (E2B, Modal, Daytona)
-- executes generated code on a THIRD PARTY'S machines. The engineering is not
-- the question; the disclosure is, and the customer — not Karant — has to be
-- able to say yes to it.
--
-- ----------------------------------------------------------------------------
-- ENFORCED AT CLAIM, NOT ONLY AT DISPATCH
-- ----------------------------------------------------------------------------
--
-- RUNNER.md says "checked at dispatch". That is where the NOTICE VERSION is
-- known, because the text lives in TypeScript — so the app checks that a
-- current acknowledgement exists before queueing.
--
-- This adds the check one step later and one layer down, where it cannot be
-- routed around: `runner_claim_job` refuses a `sandbox` runner outright if the
-- org has never acknowledged. A job queued before an acknowledgement lapsed, a
-- second dispatcher, a future code path nobody has written yet — none of them
-- can hand a customer's generated code to a third party the customer never
-- agreed to.
--
-- The two checks answer different questions and both are wanted:
--   the app  — "is the consent CURRENT?"      (version-aware, re-gates on change)
--   this one — "was there consent AT ALL?"    (unbypassable, version-agnostic)
--
-- ----------------------------------------------------------------------------
-- AN ACKNOWLEDGEMENT IS NOT WITHDRAWN, AND RUNNER.md WAS WRONG ABOUT THIS
-- ----------------------------------------------------------------------------
--
-- §11 said "revoking the acknowledgement stops dispatch". `provider_
-- acknowledgements` (0023) has no `withdrawn_at` and should not gain one: it
-- records that somebody read a specific text and agreed to it, and that is a
-- fact about a moment. You do not un-say it.
--
-- What actually stops a sandbox is REVOKING THE RUNNER — which already exists,
-- already reaches a machine nobody can walk over to, and is the thing an admin
-- would reach for anyway. Bumping the notice version is the other lever: it
-- re-gates the feature until somebody agrees to the new words, which is the
-- behaviour §11 was reaching for.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- Has this org ever agreed to a sandbox executing its generated code?
--
-- `p_version` optional: passed, it asks whether the CURRENT text was agreed to;
-- omitted, whether anything was. The claim path omits it because Postgres does
-- not know what the current text says, and guessing would either block a
-- legitimate runner or wave through consent to different words.
-- ----------------------------------------------------------------------------

create or replace function runner_sandbox_acknowledged(
  check_org uuid,
  p_version text default null
)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from provider_acknowledgements a
     where a.org_id = check_org
       and a.component_id = 'runner_sandbox'
       and (p_version is null or a.notice_version = p_version)
  );
$$;

revoke all on function runner_sandbox_acknowledged(uuid, text) from public;
grant execute on function runner_sandbox_acknowledged(uuid, text) to authenticated;

comment on function runner_sandbox_acknowledged(uuid, text) is
  'Whether an org agreed to a managed sandbox executing its generated code. '
  'With a version, whether it agreed to THAT text. docs/spec/RUNNER.md §11.';


-- ----------------------------------------------------------------------------
-- The claim, with the sandbox gate added.
--
-- Replaced wholesale rather than patched, so the function reads as one thing.
-- Everything else is 0049 unchanged: `for update skip locked`, oldest first,
-- the attempt ceiling, the agent refusal, the runner-belongs-to-caller check.
-- ----------------------------------------------------------------------------

create or replace function runner_claim_job(p_runner_id uuid)
returns table (job_id uuid, run_id uuid, org_id uuid, source_key text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org       uuid;
  v_transport text;
  v_job       uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent reads the corpus; it does not execute. Same rule as 0015.
  if is_agent() then
    raise exception 'an agent principal cannot claim runner work' using errcode = '42501';
  end if;

  select r.org_id, r.transport into v_org, v_transport
    from runners r
   where r.id = p_runner_id
     and r.user_id = (select auth.uid())
     and r.revoked_at is null;

  if v_org is null then
    raise exception 'no live runner for this principal' using errcode = '42501';
  end if;

  /*
    THE SANDBOX GATE. A third party may not receive this org's generated code
    unless somebody at that org agreed, on the record, that it could.

    Version-agnostic here on purpose — see the header. The app refuses a STALE
    acknowledgement; this refuses the absence of one, and the absence is the
    case that must never slip through whatever else changes.
  */
  if v_transport = 'sandbox' and not runner_sandbox_acknowledged(v_org) then
    raise exception
      'this organisation has not agreed to a managed sandbox executing its code'
      using errcode = '42501';
  end if;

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
-- Mandatory. 0011's header, measured twice.
-- ----------------------------------------------------------------------------

select karant_lock_down_routines();
