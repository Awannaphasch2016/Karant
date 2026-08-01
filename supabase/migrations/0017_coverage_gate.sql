-- ============================================================================
-- 0017 — THE COVERAGE GATE
--
-- S3 item 9. `check_coverage()` in 0002 is correct and stays untouched; this
-- wraps it so its documented TRAP cannot be walked into.
--
-- ----------------------------------------------------------------------------
-- THE TRAP, IN PHASE-1's OWN WORDS
-- ----------------------------------------------------------------------------
--
--   reason = 'no_commercial_documents_uploaded'      <- ready = TRUE
--       the gate PASSES because critical_total = 0, and that is the trap.
--       Nothing that could answer a contract question was ever uploaded.
--       Refuse commercial questions anyway, and say which types are absent.
--
-- `ready` answers "is the corpus internally consistent?" — every critical
-- document that EXISTS is indexed. It does not answer "could this corpus
-- possibly address a commercial question?" A project holding twenty meeting
-- notes and no contract is perfectly consistent and completely unable to say
-- what the contractor owes.
--
-- MEASURED, and this is why it is a migration rather than a comment: the MCP
-- server rendered
--
--     c.ready ? 'READY' : 'NOT READY — refuse commercial questions'
--
-- so a project with no contract reported READY to the calling model, which
-- would then answer a contract question from whatever happened to be indexed.
-- Reporting absence of a clause as absence of an obligation is the worst
-- output this product can produce.
--
-- ----------------------------------------------------------------------------
-- WHY A FUNCTION RATHER THAN FIXING THAT ONE LINE
-- ----------------------------------------------------------------------------
--
-- Because the next caller has the same trap waiting. `ready` is a field anyone
-- can read and misread; `allowed` is an answer to a question that had to be
-- asked properly — "does this question need commercial documents?" — and the
-- gate cannot be consulted without answering it.
--
-- The gate also runs BEFORE retrieval, never after. A system that searches
-- first and checks second will always find a reason to answer.
-- ============================================================================

/*
  The four doc types that gate a commercial answer. Same list as 0002's
  check_coverage() and 0003's sensitivity_for_doc_type(), named once here so a
  future fifth type is added in one place rather than three.
*/
create or replace function karant_commercial_doc_types()
returns text[] language sql immutable as
$$ select array['sow','contract','tor','cost_sheet']::text[] $$;


create or replace function coverage_gate(
  p_project_id       uuid,
  -- Does answering THIS question require a contract, SOW, TOR or cost sheet?
  -- The caller must decide; there is no default that is safe for both.
  p_needs_commercial boolean default false
)
returns table (
  allowed            boolean,
  reason             text,
  message            text,
  missing_files      text[],
  absent_doc_types   text[],
  docs_total         bigint,
  docs_embedded      bigint,
  critical_total     bigint,
  critical_embedded  bigint,
  fragments          text[]
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  c        record;
  v_absent text[];
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Scoped to what the caller can see. A gate that reported on a project they
  -- cannot open would leak its shape.
  if not (p_project_id = any(visible_project_ids())) then
    raise exception 'that project is not available to you' using errcode = '42501';
  end if;

  select * into c from check_coverage(p_project_id);

  -- Which commercially critical types were never uploaded at all. This is what
  -- "say which types are absent" needs: not a count, the names.
  select coalesce(array_agg(t order by t), '{}')
    into v_absent
    from unnest(karant_commercial_doc_types()) as t
   where not exists (
     select 1 from documents d
      where d.project_id = p_project_id
        and d.doc_type = t
        and d.status <> 'skipped_duplicate'
   );

  allowed           := false;
  reason            := c.reason;
  missing_files     := c.missing_files;
  absent_doc_types  := v_absent;
  docs_total        := c.docs_total;
  docs_embedded     := c.docs_embedded;
  critical_total    := c.critical_total;
  critical_embedded := c.critical_embedded;
  fragments         := c.fragments;

  case c.reason
    when 'no_documents' then
      message := 'Nothing has been uploaded to this project yet, so there is nothing to answer from.';

    when 'no_commercial_documents_uploaded' then
      /*
        THE TRAP. check_coverage() reports ready = TRUE here, correctly — every
        critical document that exists is indexed, and none exist. A commercial
        question is refused ANYWAY, and the refusal names what is missing so the
        user can fix it rather than wondering what went wrong.
      */
      allowed := not p_needs_commercial;
      message := case
        when p_needs_commercial then
          'This project holds ' || c.docs_total || ' document(s), but none of them is a ' ||
          array_to_string(v_absent, ', ') || '. Nothing here can answer a commercial question — ' ||
          'upload the contract, SOW, TOR or cost sheet first.'
        else
          'No commercially critical documents are held. Non-commercial questions can be ' ||
          'answered from the ' || c.docs_embedded || ' indexed document(s).'
      end;

    when 'commercial_documents_not_ready' then
      message := 'Commercially critical documents are present but not yet indexed: ' ||
                 array_to_string(c.missing_files, ', ') ||
                 '. Answering now would use an incomplete corpus.';

    when 'ok' then
      allowed := true;
      message := c.docs_embedded || ' of ' || c.docs_total || ' document(s) indexed, including ' ||
                 c.critical_embedded || ' commercially critical.';

    else
      message := 'Unrecognised coverage reason: ' || coalesce(c.reason, '(null)') ||
                 '. Refusing rather than guessing.';
  end case;

  /*
    A fragment is a partial file — a truncated export, a page range. It does not
    block an answer, but it must reach the caller, because a citation from a
    fragment is a citation from a document that is not all there.
  */
  if array_length(c.fragments, 1) > 0 then
    message := message || ' Fragments present: ' || array_to_string(c.fragments, '; ') || '.';
  end if;

  return next;
end $$;

grant execute on function coverage_gate(uuid, boolean) to authenticated;
grant execute on function karant_commercial_doc_types() to authenticated;


-- ----------------------------------------------------------------------------
-- Prove it, in the same transaction — including the trap.
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regprocedure('coverage_gate(uuid,boolean)') is null then
    raise exception '0017 failed: coverage_gate was not created';
  end if;

  -- The gate is worthless if it defaults to permissive. A caller that forgets
  -- p_needs_commercial gets the NON-commercial answer, which is the safe half
  -- only because the commercial half is what refuses.
  if (select pg_get_function_arg_default(oid, 2) from pg_proc
       where oid = 'coverage_gate(uuid,boolean)'::regprocedure) <> 'false' then
    raise exception '0017 failed: p_needs_commercial must default to false';
  end if;

  raise notice '0017 verified: coverage_gate present, p_needs_commercial defaults to false';
end $$;


-- CLAUDE.md: any migration that creates a routine ends with this.
select karant_lock_down_routines();
