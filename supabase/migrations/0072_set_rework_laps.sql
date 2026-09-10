-- =============================================================================
-- 0072 — the only way orgs.rework_laps is written
-- =============================================================================
--
-- `0071` added the column, the CHECK and the audit, and said write access was
-- "whatever `orgs` UPDATE already demands". Measured 2026-08-21, that statement
-- is true and misleading: **`orgs` has one policy, `org_read`, and one grant,
-- SELECT.** Nothing can write it. The setting was configurable in the sense
-- that a column existed.
--
-- -----------------------------------------------------------------------------
-- WHY A FUNCTION AND NOT AN UPDATE POLICY ON `orgs`
-- -----------------------------------------------------------------------------
--
-- Because RLS cannot restrict COLUMNS, and `orgs` is not a table to open.
-- `0062` states the mechanism while closing the same hazard on `runs`:
--
--   "0001 grants `update on runs` at TABLE level, and RLS cannot restrict
--    columns. So without this, any member with project visibility and clearance
--    20 could PATCH {"chain_id": null} and silently disarm both the enqueue AND
--    its only safety net."
--
-- A table-level `grant update on orgs` to let an admin change one smallint
-- would also let them PATCH the slug — which is the org's URL identity and, since
-- CHAINS.md §14, part of every run and chain address — and anything else the
-- table grows later. A column-level `grant update (rework_laps)` would fix the
-- column but still needs an UPDATE policy on a table that has never had one, and
-- the next column added is one nobody re-reads this decision for.
--
-- So `orgs` stays READ-ONLY through PostgREST and this function is the only
-- writer, in the shape `0004` and `0010` already use for privileged mutations.
-- It is auditable by name, lockable by `karant_lock_down_routines()`, and the
-- next setting gets its own function rather than inheriting a grant.
--
-- -----------------------------------------------------------------------------
-- SECURITY DEFINER, AND THE AUDIT STILL NAMES THE PERSON
-- -----------------------------------------------------------------------------
--
-- `0071`'s trigger records `(select auth.uid())`. That reads
-- `request.jwt.claims` from the SESSION, which SECURITY DEFINER does not change
-- — so the audit row names the caller, not the function owner. Asserted rather
-- than assumed: `db-checks` 12 covers the grants, and the behavioural probe run
-- against this migration confirmed a non-NULL `actor_id`.
--
-- -----------------------------------------------------------------------------
-- WHO
-- -----------------------------------------------------------------------------
--
-- `can_manage_permissions(org_id)` — admin and owner, `0006`'s bar for the
-- per-org model choice and for the same reason. This multiplies spend: laps + 1
-- is the paid-station count. A manager sees every cost line and still cannot
-- change what the org is allowed to spend per run.
-- =============================================================================

create or replace function set_rework_laps(p_org_id uuid, p_laps smallint)
returns smallint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ceiling constant smallint := 5;   -- 0071's CHECK; db-checks 12 pins it to
                                      -- MAX_EXECUTE_ITERATIONS in v2-loop.ts
  v_new smallint;
begin
  /*
    THE AGENT CAGE FIRST, and unconditionally. A caged agent that could raise
    its own org's rework ceiling could raise its own spend ceiling — the loop it
    is inside is the thing this number bounds.
  */
  if public.is_agent() then
    raise exception 'an agent may not change the rework ceiling'
      using errcode = '42501';
  end if;

  if not public.can_manage_permissions(p_org_id) then
    raise exception 'changing the rework ceiling needs admin or owner'
      using errcode = '42501';
  end if;

  if p_laps is null then
    raise exception 'rework laps must be a number, not null'
      using errcode = '22004';
  end if;

  /*
    REFUSED, NOT CLAMPED. `reworkCeiling()` in v2-loop.ts clamps because it is
    READING a value that may predate a constraint. This is the WRITE path and a
    person is at a keyboard: silently storing 5 when somebody typed 50 would
    report success for a number they did not choose, and they would find out
    from the bill. CLAUDE.md — sanitise what is DERIVED, validate what was TYPED.
  */
  if p_laps < 0 or p_laps > v_ceiling then
    raise exception 'rework laps must be between 0 and %, got %', v_ceiling, p_laps
      using errcode = '23514';
  end if;

  update public.orgs set rework_laps = p_laps
   where id = p_org_id
  returning rework_laps into v_new;

  if v_new is null then
    raise exception 'no such organisation' using errcode = 'P0002';
  end if;

  return v_new;
end;
$$;

comment on function set_rework_laps(uuid, smallint) is
  'The ONLY way orgs.rework_laps is written — CHAINS.md §6.4. `orgs` stays '
  'read-only through PostgREST (one policy, org_read; one grant, SELECT) '
  'because RLS cannot restrict columns, and a table-level UPDATE grant to let '
  'an admin change one smallint would also let them PATCH the slug, which is '
  'part of every run and chain URL since §14. Admin or owner only, agents '
  'refused, and a value above the ceiling is REFUSED rather than clamped: a '
  'person typed it, and storing 5 when they typed 50 reports success for a '
  'number they did not choose. 0071''s trigger writes the audit row and names '
  'the caller, because (select auth.uid()) reads the session and SECURITY '
  'DEFINER does not change it.';

select karant_lock_down_routines();

grant execute on function set_rework_laps(uuid, smallint) to authenticated;
