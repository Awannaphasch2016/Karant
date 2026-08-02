-- ============================================================================
-- 0025 — writing typed risk rows
-- ============================================================================
--
-- The second of the four typed tables SPRINTS.md S4 names as carrying the demo
-- answers. `0022` did `test_cases`; this does `risks`, on identical terms.
--
-- ----------------------------------------------------------------------------
-- WHY `materialised` IS NOT SET HERE
-- ----------------------------------------------------------------------------
--
-- `0005`: *"Set true when a logged risk can be matched to a correction that
-- actually happened. The register-versus-reality diff is a headline Phase 1
-- answer and it needs somewhere to record the join."*
--
-- That is a JOIN between two typed tables, not a property of one spreadsheet.
-- The register's own status column says `Done` against risks that were merely
-- reviewed, so deriving `materialised` from it would answer "did we mark this
-- closed" while appearing to answer "did this actually happen" — and the whole
-- point of the diff is that those two disagree.
--
-- It stays FALSE until `corrections` exists to join against, and the column
-- default already says so.
-- ============================================================================

create or replace function write_risks(
  p_document_id uuid,
  p_rows        jsonb
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org     uuid;
  v_project uuid;
  v_written int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if is_agent() then
    raise exception 'an agent principal cannot write typed rows' using errcode = '42501';
  end if;

  select d.org_id, d.project_id into v_org, v_project
    from documents d where d.id = p_document_id;

  if v_org is null then
    raise exception 'document % does not exist', p_document_id using errcode = '23503';
  end if;

  -- RLS restated. `postgres` owns these tables and carries BYPASSRLS, so every
  -- SECURITY DEFINER is a deliberate hole and has to re-assert what the
  -- policies would have enforced.
  if not (v_project = any(visible_project_ids())) then
    raise exception 'document % is not in a project you can see', p_document_id
      using errcode = '42501';
  end if;

  /*
    Delete-then-insert, never upsert — same reasoning as 0014 and 0022. A
    re-extraction may find FEWER rows than the last one, and an upsert leaves
    the surplus behind where it is indistinguishable from a real risk. `risks`
    has no natural key to upsert on in any case: `ref` is the register's own row
    number, unique within a sheet and repeated across every other file.
  */
  delete from risks where document_id = p_document_id;

  insert into risks (
    org_id, project_id, document_id, anchor, source_confidence,
    ref, category, description, likelihood, impact, mitigation, owner
  )
  select
    v_org, v_project, p_document_id,
    coalesce(r.anchor, '{}'::jsonb),
    r.source_confidence,
    nullif(r.ref, ''),
    nullif(r.category, ''),
    r.description,
    nullif(r.likelihood, ''),
    nullif(r.impact, ''),
    nullif(r.mitigation, ''),
    nullif(r.owner, '')
  from jsonb_to_recordset(p_rows) as r(
    anchor            jsonb,
    source_confidence real,
    ref               text,
    category          text,
    description       text,
    likelihood        text,
    impact            text,
    mitigation        text,
    owner             text
  );

  get diagnostics v_written = row_count;
  return v_written;
end $$;


/*
  The register, summarised.

  `likelihood` and `impact` are stored as TEXT because the corpus writes them as
  bare integers on one sheet and as words on another, and a numeric column would
  have to reject the second or silently coerce it. Ranked here with an explicit
  cast that tolerates both rather than in the column type, so a register using
  High/Medium/Low still counts rather than failing to load.
*/
create or replace function risk_summary(p_project_id uuid default null)
returns table (
  total          bigint,
  documents      bigint,
  with_owner     bigint,
  with_mitigation bigint,
  scored         bigint,
  high_exposure  bigint,
  materialised   bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  return query
  select
    count(*)::bigint,
    count(distinct r.document_id)::bigint,
    count(*) filter (where r.owner is not null)::bigint,
    count(*) filter (where r.mitigation is not null)::bigint,
    count(*) filter (where r.likelihood ~ '^\d+$' and r.impact ~ '^\d+$')::bigint,
    /*
      Exposure is likelihood x impact, which is what the registers' own
      "ระดับความเสี่ยง (Risk Level)" column computes as `C = A*B`. Recomputed
      rather than read, so a spreadsheet with a broken formula does not import
      its arithmetic error as fact.
    */
    count(*) filter (
      where r.likelihood ~ '^\d+$' and r.impact ~ '^\d+$'
        and (r.likelihood::int * r.impact::int) >= 9
    )::bigint,
    count(*) filter (where r.materialised)::bigint
  from risks r
  where r.project_id = any(visible_project_ids())
    and (p_project_id is null or r.project_id = p_project_id)
    -- Clearance applies to an aggregate too: a count that does not vary with
    -- what you may read is a leak through arithmetic.
    and r.sensitivity <= karant_clearance(r.org_id);
end $$;

create index if not exists risks_project on risks (project_id);
grant select on risks to authenticated;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
