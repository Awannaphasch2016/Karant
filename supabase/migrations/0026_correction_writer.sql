-- ============================================================================
-- 0026 — writing typed correction rows, and the register-versus-reality diff
-- ============================================================================
--
-- The third of the four typed tables S4 names as carrying the demo answers,
-- after `test_cases` (0022) and `risks` (0025).
--
-- ----------------------------------------------------------------------------
-- WHY `caused_by` ARRIVES AS 'unknown' AND MUST NOT BE INFERRED HERE
-- ----------------------------------------------------------------------------
--
-- 0005 calls it "the most valuable column in the whole migration" and says the
-- fact it carries "is only recoverable if this is recorded at extraction time".
-- Measured against the real workbook, the premise holds and that last clause
-- does not: NO COLUMN ANYWHERE STATES WHO CAUSED ANYTHING.
--
-- `11.WP-SE-Correction-01` has `Assign`, `Open By`, `Status`, `Priority`,
-- `ผลกระทบโครงการ` and `วิธีการแก้ไขปัญหา`. Cause is inferable by a human
-- reading Thai free text — one blocker waited on server credentials, another on
-- an analytics property — and by nothing else in the file.
--
-- So the extractor writes 'unknown' and this function does not improve on it.
-- A software house may use this table in a dispute with its client about
-- exactly this question, and an inference rendered as a record is the worst
-- thing to hand someone in that position.
--
-- It is filled by a human in the UI, or by the S4 LLM extractor with the
-- sentence the judgement rests on stored beside it. Both are still to build.
-- ============================================================================

create or replace function write_corrections(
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

  -- RLS restated: `postgres` owns these tables and carries BYPASSRLS, so a
  -- SECURITY DEFINER is a deliberate hole and has to re-assert the policy.
  if not (v_project = any(visible_project_ids())) then
    raise exception 'document % is not in a project you can see', p_document_id
      using errcode = '42501';
  end if;

  -- Delete-then-insert, never upsert. Same reasoning as 0014, 0022 and 0025.
  delete from corrections where document_id = p_document_id;

  insert into corrections (
    org_id, project_id, document_id, anchor, source_confidence,
    ref, summary, module, discipline, severity,
    raised_by, raised_on, closed_on, fix_method, caused_by
  )
  select
    v_org, v_project, p_document_id,
    coalesce(r.anchor, '{}'::jsonb),
    r.source_confidence,
    nullif(r.ref, ''),
    r.summary,
    nullif(r.module, ''),
    nullif(r.discipline, ''),
    nullif(r.severity, ''),
    nullif(r.raised_by, ''),
    r.raised_on,
    r.closed_on,
    nullif(r.fix_method, ''),
    /*
      Defaulted, never derived. `coalesce(..., 'unknown')` rather than trusting
      the caller, so a future extractor that forgets the field writes the honest
      value instead of NULL — which the check constraint would reject and which
      reads as "not applicable" rather than "not established".
    */
    coalesce(nullif(r.caused_by, ''), 'unknown')
  from jsonb_to_recordset(p_rows) as r(
    anchor            jsonb,
    source_confidence real,
    ref               text,
    summary           text,
    module            text,
    discipline        text,
    severity          text,
    raised_by         text,
    raised_on         date,
    closed_on         date,
    fix_method        text,
    caused_by         text
  );

  get diagnostics v_written = row_count;
  return v_written;
end $$;


create or replace function correction_summary(p_project_id uuid default null)
returns table (
  total            bigint,
  documents        bigint,
  open_items       bigint,
  closed_items     bigint,
  median_days_open numeric,
  by_vendor        bigint,
  by_client        bigint,
  cause_unknown    bigint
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
    count(distinct c.document_id)::bigint,
    count(*) filter (where c.closed_on is null)::bigint,
    count(*) filter (where c.closed_on is not null)::bigint,
    /*
      Median, not mean. One issue left open for six months drags a mean into
      uselessness, and "how long does a correction take here" is a question
      about the typical case.
    */
    /*
      Cast explicitly. `date - date` is INTEGER in Postgres and
      `percentile_cont` over an integer returns DOUBLE PRECISION, which does not
      match a `numeric` return column — and the mismatch surfaces at CALL time,
      not at CREATE time, because plpgsql only checks the body when it runs.
      Found that way: the function applied cleanly and failed on its first call.
    */
    (percentile_cont(0.5) within group (
      order by (c.closed_on - c.raised_on)
    ) filter (where c.closed_on is not null and c.raised_on is not null))::numeric,
    count(*) filter (where c.caused_by = 'vendor')::bigint,
    count(*) filter (where c.caused_by = 'client')::bigint,
    count(*) filter (where c.caused_by = 'unknown')::bigint
  from corrections c
  where c.project_id = any(visible_project_ids())
    and (p_project_id is null or c.project_id = p_project_id)
    -- Clearance applies to an aggregate: a count that does not vary with what
    -- you may read is a leak through arithmetic.
    and c.sensitivity <= karant_clearance(c.org_id);
end $$;


/*
  THE REGISTER-VERSUS-REALITY DIFF.

  0005 calls this "a headline Phase 1 answer". It is the question a software
  house actually wants answered about its own process: we wrote down thirty
  risks — did any of them describe what went wrong?

  Deliberately returns COUNTS AND NOTHING ELSE. Matching a risk to a correction
  is a judgement about meaning, in Thai, across two documents written months
  apart by different people, and no join predicate available here can make it.
  A function that returned "risk 14 predicted correction 2" would be inventing
  the most consequential claim in the product.

  So it reports the shape of the comparison and leaves the comparison to a human
  or to the LLM path — where the sentences behind the judgement can be stored
  and cited. `risks.materialised` is the column that will hold the answer, and
  it stays false until something entitled to decide has decided.
*/
create or replace function register_versus_reality(p_project_id uuid default null)
returns table (
  risks_logged        bigint,
  risks_materialised  bigint,
  corrections_logged  bigint,
  blockers            bigint,
  corrections_by_client bigint,
  cause_unknown       bigint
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
    (select count(*) from risks r
      where r.project_id = any(visible_project_ids())
        and (p_project_id is null or r.project_id = p_project_id)
        and r.sensitivity <= karant_clearance(r.org_id))::bigint,
    (select count(*) from risks r
      where r.materialised
        and r.project_id = any(visible_project_ids())
        and (p_project_id is null or r.project_id = p_project_id)
        and r.sensitivity <= karant_clearance(r.org_id))::bigint,
    (select count(*) from corrections c
      where c.project_id = any(visible_project_ids())
        and (p_project_id is null or c.project_id = p_project_id)
        and c.sensitivity <= karant_clearance(c.org_id))::bigint,
    /*
      A "blocker" is a correction the register itself treated as formal — in
      this corpus, the `Correction Register` sheet as opposed to the 57 QA
      findings in `Issue Case`. Read from the anchor rather than guessed from
      severity: `High` appears on QA findings too, and conflating the two turns
      three blockers into dozens.
    */
    (select count(*) from corrections c
      where c.anchor->>'sheet_name' ilike '%correction register%'
        and c.project_id = any(visible_project_ids())
        and (p_project_id is null or c.project_id = p_project_id)
        and c.sensitivity <= karant_clearance(c.org_id))::bigint,
    (select count(*) from corrections c
      where c.caused_by = 'client'
        and c.project_id = any(visible_project_ids())
        and (p_project_id is null or c.project_id = p_project_id)
        and c.sensitivity <= karant_clearance(c.org_id))::bigint,
    (select count(*) from corrections c
      where c.caused_by = 'unknown'
        and c.project_id = any(visible_project_ids())
        and (p_project_id is null or c.project_id = p_project_id)
        and c.sensitivity <= karant_clearance(c.org_id))::bigint;
end $$;

create index if not exists corrections_project on corrections (project_id);
create index if not exists corrections_caused_by on corrections (caused_by);
grant select on corrections to authenticated;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
