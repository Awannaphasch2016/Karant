-- ============================================================================
-- 0029 — appending caption chunks without destroying the text
-- ============================================================================
--
-- A caption is a chunk: it enters the index, it is retrievable, and it makes an
-- embedded image findable by what is in it. What it is NOT is a second
-- extraction of the document, and that distinction is why it needs its own
-- writer.
--
-- `write_document_chunks` (0014) is DELETE-THEN-INSERT for the whole document —
-- correct for extraction, where a re-run must not leave surplus rows behind.
-- Used for captions it would delete every text chunk the document has. Measured
-- the other way round too: writing captions directly from a script fails with
-- `permission denied for table chunks`, because 0008 removed the blanket
-- grants and `authenticated` holds SELECT only. Both roads lead here.
--
-- ----------------------------------------------------------------------------
-- SCOPED DELETE-THEN-INSERT
-- ----------------------------------------------------------------------------
--
-- Captions are replaced; text is untouched. The scope is `anchor->>'caption'`,
-- set by this function rather than trusted from the caller, so a row cannot
-- claim to be a caption in order to survive — or claim not to be in order to
-- escape replacement.
--
-- ----------------------------------------------------------------------------
-- citable = false, FORCED
-- ----------------------------------------------------------------------------
--
-- A caption describes a picture; it is not words the document contains.
-- Quoting one as though the document said it is a fabrication, exactly as
-- quoting a transcription is. The column is set here, not taken from the
-- caller — the same reasoning as `ocr-run.ts`, and for the same failure.
-- ============================================================================

create or replace function append_caption_chunks(
  p_document_id uuid,
  p_captions    jsonb
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org     uuid;
  v_project uuid;
  v_base    int;
  v_written int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent reads the corpus; it does not build it.
  if is_agent() then
    raise exception 'an agent principal cannot write caption chunks' using errcode = '42501';
  end if;

  select d.org_id, d.project_id into v_org, v_project
    from documents d where d.id = p_document_id;

  if v_org is null then
    raise exception 'document % does not exist', p_document_id using errcode = '23503';
  end if;

  -- RLS restated: `postgres` owns these tables and carries BYPASSRLS, so a
  -- SECURITY DEFINER is a deliberate hole and must re-assert the policy.
  if not (v_project = any(visible_project_ids())) then
    raise exception 'document % is not in a project you can see', p_document_id
      using errcode = '42501';
  end if;

  -- Replace captions, keep text. Scoped by the flag this function sets itself.
  delete from chunks
   where document_id = p_document_id
     and coalesce(anchor->>'caption', 'false') = 'true';

  select coalesce(max(ordinal), 0) into v_base from chunks where document_id = p_document_id;

  insert into chunks (
    org_id, project_id, document_id, ordinal, text, text_seg, lang,
    anchor_kind, anchor, page_index, char_length, citable, quality_flag
  )
  select
    v_org, v_project, p_document_id,
    v_base + row_number() over (order by cap.ordinality),
    cap.text, cap.text_seg, cap.lang,
    'image',
    /*
      `caption` and `has_bbox` are stamped HERE, not accepted from the caller.
      A row that could declare its own caption flag could exempt itself from the
      scoped delete above and accumulate on every run.
    */
    coalesce(cap.anchor, '{}'::jsonb) || jsonb_build_object('caption', true, 'has_bbox', false),
    null,
    cap.char_length,
    false,                     -- citable. Never negotiable. See the header.
    'low_ocr_confidence'
  /*
    `jsonb_array_elements ... WITH ORDINALITY`, then fields pulled out by name.

    NOT `jsonb_to_recordset(...) with ordinality as cap(...)`: Postgres rejects
    that outright — "WITH ORDINALITY cannot be used with a column definition
    list". Found at run time, because plpgsql only checks a body when it
    executes. Ordinality is needed here to give the appended captions a stable
    order relative to each other.
  */
  from (
    select e.value, e.ordinality
      from jsonb_array_elements(p_captions) with ordinality as e
  ) cap_raw
  cross join lateral (
    select
      cap_raw.value->>'text'                     as text,
      cap_raw.value->>'text_seg'                 as text_seg,
      cap_raw.value->>'lang'                     as lang,
      cap_raw.value->'anchor'                    as anchor,
      (cap_raw.value->>'char_length')::int       as char_length,
      cap_raw.ordinality                         as ordinality
  ) cap;

  get diagnostics v_written = row_count;
  return v_written;
end $$;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
