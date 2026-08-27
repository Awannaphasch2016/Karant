-- =============================================================================
-- 0070 — a chain of one
-- =============================================================================
--
-- CHAINS.md §7 has always said it: "a chain of ONE is exactly a /factory-v2
-- run". §14.5 deferred making it literal. This is that change.
--
-- -----------------------------------------------------------------------------
-- WHAT IT IS ACTUALLY FOR, WHICH IS NOT URLS
-- -----------------------------------------------------------------------------
--
-- §14.5 sold this as "one URL shape for everything". That was wrong, and §14 is
-- why: run addresses were already unified, and the station transcript stays at
-- `/factory/<org>/v2/<runId>` either way. Three narrower things are the point:
--
--   · ONE LIST. `/chains` becomes the single answer to "what is running", which
--     `factory-v2/actions.ts` names as the thing a second table would have cost:
--     "a second floor, a second dashboard, and two answers".
--   · STATION 0 REACHES A SINGLE RUN. A standalone V2 run has no obligations,
--     no clarifying questions and no closing report — nothing to answer "did we
--     do what was asked?" with. As a chain of one it gets all of them.
--   · ONE CEILING. `run_chains.budget_usd` bounds the request. A lone V2 run had
--     only its per-run $5 fuse and nothing above it.
--
-- -----------------------------------------------------------------------------
-- THE CLEARANCE BAR RISES, AND IT WAS MEASURED BEFORE IT WAS ACCEPTED
-- -----------------------------------------------------------------------------
--
-- `runs` INSERT has no clearance floor (0003), `run_chains` INSERT needs 20
-- (0065). So routing every V2 run through a chain means a junior can no longer
-- start one.
--
-- Measured 2026-08-20, against real policies with savepoints so no refusal
-- poisoned the next attempt, and with a senior control so the negatives meant
-- something:
--
--            start a V2 run   advance it   finish it   start a chain
--   junior   YES              no           no          no
--   senior   YES              YES          YES         YES
--
-- A junior could start a run and then not advance it one station. The open
-- INSERT was not a capability; it was a way to create a stranded row. Raising
-- the bar ALIGNS starting with doing, and the one real thing lost is "a junior
-- opens a request and a senior runs it" — accepted deliberately rather than
-- overlooked.
--
-- -----------------------------------------------------------------------------
-- NO CONSTRAINT SAYS `engine = 'v2'` IMPLIES `chain_id IS NOT NULL`
-- -----------------------------------------------------------------------------
--
-- It would be the obvious way to make this stick, and it is refused. `runs` and
-- `run_chains` are written in two statements from the application, and a CHECK
-- would make the INSERT of a run fail before its chain could be attached —
-- there is no ordering that satisfies it without a deferred constraint or a
-- trigger, and both put the rule somewhere nobody reading `startRun` would find
-- it. `db-checks` asserts the invariant instead, where a violation is REPORTED
-- with the rows that broke it rather than surfacing as a constraint name in a
-- server action.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1 — the backfill
-- -----------------------------------------------------------------------------
--
-- Every standalone V2 run gets a chain of one, so `/chains` is genuinely the
-- whole list rather than one that silently omits what came before.
--
-- These chains are HONEST rather than invented. Each carries:
--
--   · the run's own prompt, which is what the person actually typed;
--   · `plan` naming the line with `chosenByHand`, because that is exactly how it
--     was chosen — a dropdown, not a model reading a request. Writing the brief
--     into `quote` would manufacture the evidence §4.3 exists to demand;
--   · `proposed_at` NULL — 0068's whole point. Station 0's paid half never ran
--     on these, and an empty `obligations` array must not read as "the request
--     asks for nothing";
--   · `position` and `status` derived from the run, so a finished run does not
--     appear as a chain still waiting on somebody.
--
-- `created_by` comes from the run. A chain whose creator differs from the
-- person who started the work would be a fiction, and 0065's INSERT policy
-- requires it to be the caller — which is why this runs as the migration role
-- and not through PostgREST.
--
-- ONE ROW AT A TIME, DELIBERATELY. A set-based INSERT would then have to pair
-- each new chain back to its run, and the only columns available to match on
-- are project, creator, timestamp and line — which cross-match if two runs of
-- the same line were started in the same project by the same person in the same
-- microsecond. Rare is not never, and a mispaired chain is silent. The loop
-- carries the run id in a variable, so the pairing is exact by construction.
--
-- `runs_chain_id_immutable` (0062) makes `chain_id` write-once, so this can only
-- ever write into a NULL and can never re-point a run that already has a chain.
-- That is what makes the migration safe to re-apply.
do $$
declare
  r          record;
  new_chain  uuid;
  made       int := 0;
  skipped    int := 0;
begin
  for r in
    select id, org_id, client_id, project_id, prompt, workflow_row, status,
           budget_usd, spend_usd, created_by, created_at, ended_at
      from runs
     where engine = 'v2'
       and chain_id is null
     order by created_at
  loop
    -- A run whose line is not one of the ten would violate
    -- run_chains_plan_valid. Counted and reported, never silently dropped.
    if not (r.workflow_row = any (karant_workflow_rows())) then
      skipped := skipped + 1;
      continue;
    end if;

    insert into run_chains
      (org_id, client_id, project_id, prompt, plan, plan_lines,
       position, status, budget_usd, spend_usd, created_by, created_at, ended_at)
    values (
      r.org_id, r.client_id, r.project_id, r.prompt,
      jsonb_build_array(jsonb_build_object('line', r.workflow_row, 'chosenByHand', true)),
      array[r.workflow_row]::text[],
      -- A finished run's single line is behind it; anything else is current.
      case when r.status in ('done','failed','abandoned') then 1 else 0 end,
      case
        when r.status = 'done'        then 'done'
        when r.status = 'failed'      then 'failed'
        when r.status = 'abandoned'   then 'abandoned'
        when r.status = 'blocked_ask' then 'blocked'
        else 'running'
      end,
      -- The chain's ceiling starts at the RUN's own, not at 0065's $25 default.
      -- Inventing headroom nobody authorised is the wrong direction to be wrong.
      greatest(r.budget_usd, 0),
      r.spend_usd,
      r.created_by, r.created_at, r.ended_at
    )
    returning id into new_chain;

    update runs set chain_id = new_chain where id = r.id;
    made := made + 1;
  end loop;

  raise notice '0070: backfilled % chain(s) of one; skipped % run(s) whose line is not one of the ten',
    made, skipped;
end $$;

comment on table run_chains is
  'One request walked across one or more production lines, stopping at every '
  'human gate. A chain of ONE is exactly a Factory V2 run — CHAINS.md §7 — and '
  'since 0070 that is literal rather than an analogy: every V2 run has a chain, '
  'so /chains is the single answer to "what is running" and station 0''s '
  'obligations, questions and closing report reach a single run. No credential '
  'column: every station runs inside a person''s request, because every line''s '
  'final segment is empty and a line boundary is always crossed by a person.';
