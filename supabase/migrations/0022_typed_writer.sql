-- ============================================================================
-- 0022 — writing typed test-case rows
-- ============================================================================
--
-- SPRINTS.md S4: *"'How many test cases failed?' is answered by SQL over
-- `test_cases`, returns the true count, and reports BOTH total and
-- distinct-ref counts."*
--
-- `0005` created the eight typed tables. Nothing has ever written to one. This
-- adds the writer for `test_cases`, on the same terms as
-- `write_document_chunks` in `0014`.
--
-- ----------------------------------------------------------------------------
-- DELETE-THEN-INSERT, NOT UPSERT
-- ----------------------------------------------------------------------------
--
-- Same reasoning as `0014`. A re-extraction may find FEWER rows than the
-- previous one — a corrected column heuristic, a sheet that stopped matching,
-- a file replaced with a shorter revision. An upsert keyed on anything leaves
-- the surplus rows behind, and the surplus rows are indistinguishable from real
-- ones to the query that counts them.
--
-- `test_cases` has no natural key to upsert on anyway: `ref` is not unique
-- (the same TC appears in a STAGING run and a UAT run), and it is nullable.
--
-- ----------------------------------------------------------------------------
-- WHY BOTH COUNTS ARE A FUNCTION AND NOT A NOTE IN THE DOCS
-- ----------------------------------------------------------------------------
--
-- On the real corpus: 883 rows, 124 distinct refs, and SIX failing rows across
-- THREE distinct references — `TC_Calendar_8`, `TC_GIT Channel_4`,
-- `TC_Service fee_11`, each recorded twice because the same suite was filed as
-- both a test report and a UAT report.
--
-- "How many test cases failed?" therefore has two true answers, and either one
-- alone misleads: 6 overstates how much of the system is broken, 3 understates
-- how many times it was observed broken. `test_case_summary()` returns both so
-- the answer path cannot quietly pick one.
-- ============================================================================


create or replace function write_test_cases(
  p_document_id uuid,
  p_rows        jsonb
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org       uuid;
  v_project   uuid;
  v_written   int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent reads the corpus; it does not build it. Same rule as
  -- claim_next_document() and write_document_chunks().
  if is_agent() then
    raise exception 'an agent principal cannot write typed rows' using errcode = '42501';
  end if;

  select d.org_id, d.project_id into v_org, v_project
    from documents d
   where d.id = p_document_id;

  if v_org is null then
    raise exception 'document % does not exist', p_document_id using errcode = '23503';
  end if;

  /*
    RLS restated. `postgres` owns these tables and carries BYPASSRLS, so every
    SECURITY DEFINER is a deliberate hole and has to re-assert what the policies
    would have enforced. Without this, any authenticated user could write typed
    rows into any tenant's project by passing its document id.
  */
  if not (v_project = any(visible_project_ids())) then
    raise exception 'document % is not in a project you can see', p_document_id
      using errcode = '42501';
  end if;

  -- See the header: delete-then-insert, never upsert.
  delete from test_cases where document_id = p_document_id;

  insert into test_cases (
    org_id, project_id, document_id, anchor, source_confidence,
    ref, family, title, precondition, steps, expected, actual,
    result, run_kind, run_on
  )
  select
    v_org, v_project, p_document_id,
    coalesce(r.anchor, '{}'::jsonb),
    r.source_confidence,
    nullif(r.ref, ''),
    nullif(r.family, ''),
    /*
      `title` is NOT NULL in 0005. A row that reached here with no title is a
      defect in the extractor, and coalescing it to '(untitled)' would bury
      that defect in data someone later counts. It is stated rather than
      hidden — the extractor already refuses to emit such a row.
    */
    r.title,
    nullif(r.precondition, ''),
    nullif(r.steps, ''),
    nullif(r.expected, ''),
    nullif(r.actual, ''),
    coalesce(r.result, 'unknown'),
    coalesce(r.run_kind, 'unknown'),
    r.run_on
  from jsonb_to_recordset(p_rows) as r(
    anchor            jsonb,
    source_confidence real,
    ref               text,
    family            text,
    title             text,
    precondition      text,
    steps             text,
    expected          text,
    actual            text,
    result            text,
    run_kind          text,
    run_on            date
  );

  get diagnostics v_written = row_count;
  return v_written;
end $$;


/*
  BOTH NUMBERS, ALWAYS.

  Returning one count and documenting the other is how the wrong one gets used.
  `distinct_*` counts references; `total_*` counts recorded observations. Rows
  with a NULL ref are counted in the totals and cannot be counted in the
  distincts, so `unreferenced` is reported too rather than letting the two
  silently disagree by an unexplained amount.
*/
create or replace function test_case_summary(p_project_id uuid default null)
returns table (
  total_cases        bigint,
  distinct_refs      bigint,
  unreferenced       bigint,
  total_failed       bigint,
  distinct_failed    bigint,
  total_passed       bigint,
  distinct_passed    bigint,
  blocked            bigint,
  not_run            bigint,
  unknown_result     bigint,
  documents          bigint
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
    count(distinct t.ref)::bigint,
    count(*) filter (where t.ref is null)::bigint,
    count(*) filter (where t.result = 'fail')::bigint,
    count(distinct t.ref) filter (where t.result = 'fail')::bigint,
    count(*) filter (where t.result = 'pass')::bigint,
    count(distinct t.ref) filter (where t.result = 'pass')::bigint,
    count(*) filter (where t.result = 'blocked')::bigint,
    count(*) filter (where t.result = 'not_run')::bigint,
    count(*) filter (where t.result = 'unknown')::bigint,
    count(distinct t.document_id)::bigint
  from test_cases t
  where t.project_id = any(visible_project_ids())
    and (p_project_id is null or t.project_id = p_project_id)
    /*
      CLEARANCE APPLIES HERE TOO.

      `test_cases.sensitivity` is inherited from the parent document by 0005's
      trigger, and a junior who cannot read a cost sheet must not be able to
      count its rows either. An aggregate is a read: a count that varies with
      what you are allowed to see is correct, and one that does not is a leak
      through arithmetic.
    */
    and t.sensitivity <= karant_clearance(t.org_id);
end $$;


-- Which references failed, for the answer that has to name them. Same
-- clearance rule as the summary, for the same reason.
create or replace function failed_test_cases(p_project_id uuid default null)
returns table (
  ref          text,
  title        text,
  runs         bigint,
  documents    bigint,
  last_run_on  date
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
    t.ref,
    min(t.title),
    count(*)::bigint,
    count(distinct t.document_id)::bigint,
    max(t.run_on)
  from test_cases t
  where t.result = 'fail'
    and t.project_id = any(visible_project_ids())
    and (p_project_id is null or t.project_id = p_project_id)
    and t.sensitivity <= karant_clearance(t.org_id)
  group by t.ref
  order by count(*) desc, t.ref;
end $$;


create index if not exists test_cases_project_result on test_cases (project_id, result);
create index if not exists test_cases_ref on test_cases (ref) where ref is not null;

grant select on test_cases to authenticated;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
