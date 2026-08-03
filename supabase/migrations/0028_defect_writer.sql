-- ============================================================================
-- 0028 — writing typed defect rows
-- ============================================================================
--
-- The fourth of the tables S4 names as carrying the demo answers, after
-- `test_cases` (0022), `risks` (0025) and `corrections` (0026).
--
-- ----------------------------------------------------------------------------
-- THIS WAS ALMOST NOT BUILT, ON A CLAIM THAT WAS NOT CHECKED
-- ----------------------------------------------------------------------------
--
-- It was recommended against on the grounds that "the corpus has no defect
-- register distinct from Issue Case". That was wrong, and it was wrong because
-- nobody looked. The corpus holds FOUR `GIT Defect Report (STAGING)` sheets:
--
--   20.…_Template            0 defects, 25 rows refused as scaffold
--   26.…_UAT                 0 defects, 25 rows refused
--   24.…_Test Report_Result  3 REAL DEFECTS, 24 rows refused
--   27.…_UAT Report          3 REAL DEFECTS, 24 rows refused
--
-- DEF-001, DEF-002 and DEF-003 link by `Test Case ID` to TC_Calendar_8,
-- TC_GIT Channel_4 and TC_Service fee_11 — precisely the three failures the
-- `test_cases` extractor found independently. Two extractors built separately,
-- agreeing on the same three, by reference.
--
-- ----------------------------------------------------------------------------
-- A GAP IN 0005, RAISED RATHER THAN WORKED AROUND
-- ----------------------------------------------------------------------------
--
-- `defects` has no column linking a defect to the test case that found it, even
-- though `Test Case ID` is the SECOND column of the software house's own form
-- and is the thing that makes DEF-001 traceable to TC_Calendar_8.
--
-- It is stored in `anchor.related_test_case` here, which is defensible — the
-- anchor locates the record — and is not the same as a first-class column that
-- can be joined and indexed. Adding one is a change to 0005 and therefore a
-- decision to raise, not to make quietly. Until then a join has to reach into
-- jsonb, and that is recorded here so the next person knows it was noticed.
--
-- `expected` and `actual` are likewise not columns. They are read by the
-- extractor because equality between them is what identifies an unfilled
-- template row, and then discarded.
-- ============================================================================

create or replace function write_defects(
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

  -- RLS restated: `postgres` owns these tables and carries BYPASSRLS.
  if not (v_project = any(visible_project_ids())) then
    raise exception 'document % is not in a project you can see', p_document_id
      using errcode = '42501';
  end if;

  -- Delete-then-insert, never upsert. Same reasoning as 0014, 0022, 0025, 0026.
  delete from defects where document_id = p_document_id;

  insert into defects (
    org_id, project_id, document_id, anchor, source_confidence,
    ref, module, surface, priority, status, summary
  )
  select
    v_org, v_project, p_document_id,
    coalesce(r.anchor, '{}'::jsonb),
    r.source_confidence,
    nullif(r.ref, ''),
    nullif(r.module, ''),
    nullif(r.surface, ''),
    nullif(r.priority, ''),
    nullif(r.status, ''),
    r.summary
  from jsonb_to_recordset(p_rows) as r(
    anchor            jsonb,
    source_confidence real,
    ref               text,
    module            text,
    surface           text,
    priority          text,
    status            text,
    summary           text
  );

  get diagnostics v_written = row_count;
  return v_written;
end $$;


/*
  Defects, and the test cases they came from.

  The join reaches into `anchor->>'related_test_case'` because 0005 has no
  column for it — see the header. Written as a function rather than left to
  callers so there is ONE place that knows about the jsonb reach, and one place
  to change when the column exists.
*/
create or replace function defect_summary(p_project_id uuid default null)
returns table (
  total              bigint,
  distinct_refs      bigint,
  documents          bigint,
  linked_to_test_case bigint,
  distinct_test_cases bigint,
  open_items         bigint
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
    count(distinct d.ref)::bigint,
    count(distinct d.document_id)::bigint,
    count(*) filter (where d.anchor->>'related_test_case' is not null)::bigint,
    count(distinct d.anchor->>'related_test_case')::bigint,
    count(*) filter (where d.status is null or d.status !~* '^(closed|done|fixed|resolved)$')::bigint
  from defects d
  where d.project_id = any(visible_project_ids())
    and (p_project_id is null or d.project_id = p_project_id)
    -- Clearance applies to an aggregate too.
    and d.sensitivity <= karant_clearance(d.org_id);
end $$;

create index if not exists defects_project on defects (project_id);
create index if not exists defects_ref on defects (ref) where ref is not null;
grant select on defects to authenticated;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
