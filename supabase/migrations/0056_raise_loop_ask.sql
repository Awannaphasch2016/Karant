/*
  =============================================================================
  0056 — A STALLED LOOP RAISES ITS OWN ASK
  =============================================================================

  Factory V2's Execute station loops, and stops when two passes in a row close
  nothing. What it does then is hand the run to a person — which means writing a
  row to `asks`, and a browser session cannot write one:

      permission denied for table asks

  That refusal is CORRECT and must stay. `authenticated` has SELECT and UPDATE
  on `asks` and no INSERT, by design, and `0001` says why directly above the
  column that would have carried the fabrication:

      WHY the run stopped. Every one of these is computed by orchestrator code
      from an observable property of the run or the proposed action. None is a
      field the model wrote about itself — an agent that is confidently wrong
      would otherwise sail through the very gate built to catch it.

  Granting `authenticated` INSERT would let any signed-in person post an ask
  with a `reason` and `headline` of their choosing. The whole value of an ask is
  that its contents were DERIVED, not asserted.

  -----------------------------------------------------------------------------
  SO THE FUNCTION DERIVES THEM, AND TAKES ONE ARGUMENT
  -----------------------------------------------------------------------------

  `karant_raise_loop_ask(p_run_id)`. Everything on the row is read from the run:

    org_id · client_id · project_id   from `runs`, never from the caller
    reason                            the literal 'loop', not a parameter
    headline                          composed here from the open-item count
    decision_point                    left null — the 17-value vocabulary is
                                      still undefined (FACTORY.md section 15)

  There is nothing a caller can put in the row. The only thing it supplies is
  WHICH run, and even that is checked.

  -----------------------------------------------------------------------------
  IT REFUSES A RUN THAT HAS NOT ACTUALLY STALLED
  -----------------------------------------------------------------------------

  `no_progress_iterations >= 2` is read from the row, so a caller cannot claim a
  stall that did not happen. Without this the function would be the fabrication
  route the grant was withheld to prevent, one indirection further away.

  Idempotent: a run already `blocked_ask` with an open ask returns that ask
  rather than raising a second one. Two asks for one stall is two people
  answering the same question.

  Caller must be able to SEE the run and hold clearance >= 20 — the same bar
  0003 sets for advancing a run, since raising an ask is a write against it.
*/

create or replace function karant_raise_loop_ask(p_run_id uuid)
returns table (ask_id uuid, already_open boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run     public.runs%rowtype;
  v_open    int;
  v_existing uuid;
  v_new     uuid;
begin
  select * into v_run
    from public.runs
   where id = p_run_id
     and project_id = any(public.visible_project_ids());

  if not found then
    raise exception 'That run does not exist, or you cannot see it.'
      using errcode = 'insufficient_privilege';
  end if;

  if public.karant_clearance(v_run.org_id) < 20 then
    raise exception 'Raising an ask needs senior clearance or above.'
      using errcode = 'insufficient_privilege';
  end if;

  /* The stall is a property of the row, not a claim by the caller. */
  if coalesce(v_run.no_progress_iterations, 0) < 2 then
    raise exception 'That run has not stalled — % consecutive passes without progress.',
      coalesce(v_run.no_progress_iterations, 0)
      using errcode = 'check_violation';
  end if;

  /* Already handed over. Return the existing one rather than raising a twin. */
  select a.id into v_existing
    from public.asks a
   where a.run_id = p_run_id and a.state = 'open'
   order by a.created_at desc
   limit 1;

  if v_existing is not null then
    return query select v_existing, true;
    return;
  end if;

  v_open := coalesce(jsonb_array_length(v_run.open_items), 0);

  insert into public.asks (org_id, client_id, project_id, run_id, reason, headline)
  values (
    v_run.org_id, v_run.client_id, v_run.project_id, p_run_id, 'loop',
    'Execute stopped making progress with ' || v_open || ' item(s) still open'
  )
  returning id into v_new;

  update public.runs
     set status = 'blocked_ask', pending_ask_id = v_new
   where id = p_run_id;

  return query select v_new, false;
end;
$$;

grant execute on function karant_raise_loop_ask(uuid) to authenticated;

/*
  Required by 0011. `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE ON ROUTINES FROM
  PUBLIC` does not stop a NEW function carrying the built-in PUBLIC EXECUTE
  grant on this database — measured twice, and this migration creates one.
*/
select karant_lock_down_routines();
