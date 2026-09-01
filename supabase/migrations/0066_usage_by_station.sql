-- =============================================================================
-- 0066 — usage_ledger LEARNS WHICH STATION SPENT THE MONEY
-- =============================================================================
--
-- prompt/CHAINS.md §13.2. The interface wants a per-station row — model, tokens,
-- cost, time — and only three of those four are reachable.
--
--   time per station       run_events carries function_id already.  OK
--   model / tokens / USD   usage_ledger scopes to run_id and NOT to a station
--
-- So a chain view could say a RUN cost $2.05 and never which of its eleven
-- stations did. The station is technically recoverable by parsing the
-- idempotency key — `{run_id}:{step}` — and that is exactly what must not be
-- built on: a key exists to be UNIQUE, and the moment a display depends on
-- parsing it, the key can no longer be changed. `0001`'s own comment pins its
-- shape for idempotency, not for querying.
--
-- -----------------------------------------------------------------------------
-- THE PARAMETER IS ADDED WITH A DROP, NOT WITH A `create or replace`
-- -----------------------------------------------------------------------------
--
-- `record_usage` takes ten arguments, four of them defaulted. Adding an
-- eleventh with `create or replace function` does NOT replace it — a different
-- argument list is a different function, so Postgres would keep BOTH and
-- PostgREST would then have two candidates for `rpc("record_usage", …)`.
--
-- The failure would not be a clean ambiguity error either. PostgREST resolves an
-- RPC by the NAMES in the JSON body, so a caller that omits the new parameter
-- would silently keep hitting the OLD function — and every usage row would go on
-- being written without a station while the new column sat there empty, looking
-- like nothing was spending. That is `0039`'s shape: a change that applies
-- cleanly, reports success, and does nothing.
--
-- So the old signature is dropped by its exact argument list first.
-- `0011`'s rule then applies to the new one, and the file ends with the lockdown.
-- =============================================================================

alter table usage_ledger add column if not exists function_id smallint;

comment on column usage_ledger.function_id is
  'Which of the eleven stations spent this, when a run did. NULL for spend that '
  'has no station — OCR, captioning, embedding — and for every row written '
  'before 0066. The interface must render that as NO DATA and never as zero: '
  'absent and free are different facts, which is the same distinction §6.3 '
  'requires of a station that did not check anything.';

alter table usage_ledger
  add constraint usage_ledger_function_id_range
  check (function_id is null or function_id between 1 and 11);

/* The chain view reads a run's spend station by station, newest first. */
create index if not exists usage_ledger_run_station_idx
  on usage_ledger (run_id, function_id) where run_id is not null;


-- -----------------------------------------------------------------------------
-- record_usage, with the station
-- -----------------------------------------------------------------------------
drop function if exists record_usage(uuid, text, text, numeric, numeric, text, uuid, uuid, uuid, text);

/*
  ----------------------------------------------------------------------------
  THE BODY BELOW IS 0010's, PATCHED — NOT REWRITTEN.
  ----------------------------------------------------------------------------

  A first draft of this migration retyped it and silently dropped FIVE things:
  the `is_stable_idempotency_key` guard that refuses a timestamp or a random
  value, the negative-amount refusal, both org-consistency checks that the
  absent foreign keys do not cover, and — worst — the
  `update runs set spend_usd = spend_usd + p_usd` that makes `runs.budget_usd`
  reachable at all. Without that last line every budget check in the product
  would have passed forever, and nothing would have said so.

  Nothing failed to catch it; reading 0010 did. So this is generated from that
  file's exact text with FOUR edits: one parameter, one range guard, one column
  name and one value. Everything else is byte-for-byte 0010's.
*/
create or replace function record_usage(
  p_org_id          uuid,
  p_kind            text,
  p_vendor          text,
  p_units           numeric,
  p_usd             numeric,
  p_idempotency_key text,
  p_project_id      uuid default null,
  p_run_id          uuid default null,
  p_document_id     uuid default null,
  p_model           text default null,
  p_function_id     smallint default null
)
returns table (ledger_id bigint, charged boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id bigint;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not is_stable_idempotency_key(p_idempotency_key) then
    raise exception
      'idempotency_key % is not a stable key. Use ''{job_id}:{step_name}'' derived from persisted state — never a timestamp, never a random value.',
      coalesce(p_idempotency_key, '<null>')
      using errcode = '22023';
  end if;

  if p_function_id is not null and (p_function_id < 1 or p_function_id > 11) then
    raise exception 'station must be between 1 and 11, got %', p_function_id
      using errcode = '22023';
  end if;

  if p_usd < 0 or p_units < 0 then
    raise exception 'usage cannot be negative (units=%, usd=%)', p_units, p_usd
      using errcode = '22023';
  end if;

  -- RLS restated, part 1: the human boundary. is_org_member() is itself
  -- SECURITY DEFINER and keyed on auth.uid(), so it answers for the CALLER even
  -- though current_user is now the owner.
  if not is_org_member(p_org_id) then
    raise exception 'not a member of org %', p_org_id using errcode = '42501';
  end if;

  -- RLS restated, part 2: the agent cage on usage_ledger, which reads
  --   with check (not is_agent() or org_id = agent_org())
  -- and would have been skipped here.
  if is_agent() then
    if p_org_id <> agent_org() then
      raise exception 'caged agent cannot bill org %', p_org_id using errcode = '42501';
    end if;
    if p_run_id is distinct from agent_run() then
      raise exception 'caged agent cannot bill run %', p_run_id using errcode = '42501';
    end if;
  end if;

  -- Referential consistency the FKs do not cover: usage_ledger.run_id and
  -- .project_id are bare uuids with no foreign key, so a mismatched org would
  -- otherwise be accepted and quietly bill the wrong tenant.
  if p_run_id is not null
     and not exists (select 1 from runs where id = p_run_id and org_id = p_org_id) then
    raise exception 'run % does not belong to org %', p_run_id, p_org_id using errcode = '23503';
  end if;

  if p_project_id is not null
     and not exists (select 1 from projects where id = p_project_id and org_id = p_org_id) then
    raise exception 'project % does not belong to org %', p_project_id, p_org_id using errcode = '23503';
  end if;

  insert into usage_ledger (
    org_id, project_id, run_id, document_id,
    kind, vendor, model, units, usd, idempotency_key, function_id
  )
  values (
    p_org_id, p_project_id, p_run_id, p_document_id,
    p_kind, p_vendor, p_model, p_units, p_usd, p_idempotency_key, p_function_id
  )
  on conflict (idempotency_key) do nothing
  returning id into v_id;

  if v_id is not null then
    -- Counters live on the row, never in worker memory across a suspend (0001
    -- §6). Incremented only on a real insert, so a replay does not double it
    -- here either — which is the half of idempotency that is easy to forget.
    if p_run_id is not null then
      update runs set spend_usd = spend_usd + p_usd where id = p_run_id;
    end if;
    return query select v_id, true;
  else
    -- Already paid for. Hand back the original row rather than the new numbers:
    -- a retry that reused a persisted artifact cost nothing the second time,
    -- and the caller must be able to tell the difference.
    return query
      select l.id, false from usage_ledger l where l.idempotency_key = p_idempotency_key;
  end if;
end $$;

comment on function record_usage(uuid, text, text, numeric, numeric, text, uuid, uuid, uuid, text, smallint) is
  'The ONLY way usage_ledger is written. 0010 established that; 0066 added '
  'p_function_id and DROPPED the ten-argument form first, because a '
  'create-or-replace with a longer argument list makes an OVERLOAD and PostgREST '
  'would have gone on calling the old one while the new column stayed empty.';

select karant_lock_down_routines();

grant execute on function record_usage(uuid, text, text, numeric, numeric, text, uuid, uuid, uuid, text, smallint)
  to authenticated;
