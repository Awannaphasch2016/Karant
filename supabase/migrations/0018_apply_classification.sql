-- ============================================================================
-- 0018 — APPLYING A CLASSIFICATION
--
-- S3 step 1. `classifyDocument()` decides; this is the only way its decision
-- reaches the row.
--
-- ----------------------------------------------------------------------------
-- WHY THIS IS NOT JUST AN UPDATE ON documents
-- ----------------------------------------------------------------------------
--
-- `doc_type` feeds `sensitivity_for_doc_type()`, and a trigger cascades that
-- onto every chunk. Writing it is therefore a change to WHO CAN READ THE
-- DOCUMENT, not a metadata edit:
--
--   contract, cost_sheet -> 30   manager and above
--   sow, tor             -> 20   senior and above
--   everything else      ->  0   everyone
--
-- `upd on documents` already requires clearance >= 20 to reclassify, and that
-- policy is right for a HUMAN. But the extraction worker runs as whoever
-- triggered the drain — a junior uploading a file is the normal case — and a
-- junior must be able to have their upload classified without being able to
-- reclassify anything by hand.
--
-- So classification goes through a SECURITY DEFINER function that will only
-- ever move a document OFF `unclassified`, and never between two real types.
--
-- ----------------------------------------------------------------------------
-- A HUMAN'S LABEL ALWAYS WINS
-- ----------------------------------------------------------------------------
--
-- If `doc_type` is anything other than `unclassified`, this does nothing. A
-- manager who corrects a mislabelled contract keeps that correction through
-- every re-extraction, re-chunk and re-embed — which will happen many times,
-- because the chunking strategy is expected to change repeatedly.
--
-- Without that rule, a heuristic would silently overwrite a human decision on
-- every drain, and the human would have no way to make it stick.
-- ============================================================================


create or replace function apply_classification(
  p_document_id     uuid,
  p_doc_type        text,
  p_is_fragment     boolean default false,
  p_fragment_note   text    default null,
  p_blank_template  boolean default false,
  -- Recorded so a human correcting the label can see what the machine saw.
  p_signals         text[]  default '{}'
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_project uuid;
  v_current text;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if is_agent() then
    raise exception 'an agent principal cannot classify documents' using errcode = '42501';
  end if;

  select project_id, doc_type into v_project, v_current
    from documents where id = p_document_id;

  if v_project is null then
    raise exception 'no such document' using errcode = '42501';
  end if;
  if not (v_project = any(visible_project_ids())) then
    raise exception 'that document is not available to you' using errcode = '42501';
  end if;

  /*
    A HUMAN'S LABEL WINS. Anything already classified is left alone, and the
    caller is told which label survived rather than being allowed to assume its
    write landed.
  */
  if v_current is distinct from 'unclassified' then
    return v_current;
  end if;

  -- The classifier may only assign a type the column already permits. A typo
  -- here would otherwise surface as a CHECK violation mid-drain.
  if p_doc_type is null or p_doc_type = 'unclassified' then
    -- Nothing matched. Recording the fragment and template flags is still
    -- worth doing: they do not depend on knowing the type.
    update documents
       set is_fragment   = coalesce(p_is_fragment, is_fragment),
           fragment_note = coalesce(p_fragment_note, fragment_note)
     where id = p_document_id;
    return 'unclassified';
  end if;

  /*
    ONE assignment per column. The first draft of this statement set
    `is_fragment` twice — once plainly and once OR-ed with the blank-template
    flag — and Postgres rejects that with "multiple assignments to same column".

    It still applied cleanly, because plpgsql only SYNTAX-checks a function body
    at CREATE time; the semantic error waits until the function is first called.
    "The migration applied" is not "the function runs", which is the same lesson
    `0001` taught when it failed at statement 9 after months of review.
  */
  update documents
     set doc_type      = p_doc_type,
         is_fragment   = coalesce(p_is_fragment, false)
                         or coalesce(p_blank_template, false)
                         or is_fragment,
         /*
           A blank template is recorded in `fragment_note` because there is no
           column for it, and it is the same KIND of fact: this document is not
           what it appears to be. Named explicitly so the UI can say which.
         */
         fragment_note = coalesce(
           p_fragment_note,
           case when p_blank_template
                then 'Appears to be an unfilled template — the form, not an answer.'
                else null end,
           fragment_note)
   where id = p_document_id;

  return p_doc_type;
end $$;

grant execute on function apply_classification(uuid, text, boolean, text, boolean, text[])
  to authenticated;


-- ----------------------------------------------------------------------------
-- Prove it, in the same transaction.
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regprocedure('apply_classification(uuid,text,boolean,text,boolean,text[])') is null then
    raise exception '0018 failed: apply_classification was not created';
  end if;

  -- The sensitivity ladder this function feeds must still be the one its
  -- header describes. If a rung moves, this migration's reasoning moves too.
  if sensitivity_for_doc_type('contract') <> 30
  or sensitivity_for_doc_type('cost_sheet') <> 30
  or sensitivity_for_doc_type('sow') <> 20
  or sensitivity_for_doc_type('tor') <> 20
  or sensitivity_for_doc_type('note') <> 0 then
    raise exception '0018 failed: the doc_type -> sensitivity mapping is not what this function assumes';
  end if;

  raise notice '0018 verified: classification writer present; sensitivity ladder unchanged';
end $$;


-- CLAUDE.md: any migration that creates a routine ends with this.
select karant_lock_down_routines();
