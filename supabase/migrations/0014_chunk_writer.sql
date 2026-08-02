-- ============================================================================
-- 0014 — THE CHUNK WRITER
--
-- S3 items 5 and 8. The only way extraction output reaches `chunks`.
--
-- ----------------------------------------------------------------------------
-- WHY A FUNCTION, RESTATED BECAUSE IT IS THE PRODUCT'S LOAD-BEARING CLAIM
-- ----------------------------------------------------------------------------
--
-- `chunks` has one policy — `sel` — and after 0012 one grant: SELECT. No user
-- can INSERT, and 0013's self-check fails the migration if that ever changes.
--
-- A chunk is what an answer CITES: the verbatim Thai the product quotes plus an
-- anchor that resolves to a page and clause in a real file. A user-writable
-- `chunks` means a user can fabricate a passage, attribute it to a government
-- document, and have every downstream citation check pass because the row
-- genuinely exists. "Every answer resolves to a page, clause or cell in a real
-- file" survives only while nothing but the ingest path can write one.
--
-- SECURITY DEFINER is therefore a deliberate hole in RLS, and — as in 0010 and
-- 0013 — everything the policies would have enforced is restated in the body.
-- `postgres` owns these tables and carries rolbypassrls, so RLS does not apply
-- inside this function at all.
--
-- ----------------------------------------------------------------------------
-- IDEMPOTENCY ON A NATURAL KEY
-- ----------------------------------------------------------------------------
--
-- SPRINTS.md S3 item 8: "idempotency on a natural key". The key is
-- `chunks (document_id, ordinal)` — already UNIQUE in 0001.
--
-- The acceptance criterion is "killing the worker mid-run loses nothing and
-- re-pays no extraction cost". So a re-run must converge, not accumulate. This
-- REPLACES the document's chunks wholesale inside one transaction:
--
--   * upserting alone is not enough. A re-extraction that produces FEWER chunks
--     than the last one would leave the surplus high ordinals behind, and those
--     orphans stay retrievable and citable — text that is no longer in the
--     document, quoted as though it were.
--   * delete-then-insert in one transaction is atomic. A reader either sees the
--     old set or the new one, never a half-written document.
--
-- ----------------------------------------------------------------------------
-- THE OFFSET ASSERTION
-- ----------------------------------------------------------------------------
--
-- CLAUDE.md: "Offsets via Array.from(), not String.length. Assert
-- Array.from(text).length === char_length(text) at ingest."
--
-- Enforced here, per chunk, and it RAISES. `String.length` counts UTF-16 code
-- units, which agree with codepoints for every Thai character — so the mistake
-- is invisible across this entire corpus until one emoji or rare CJK character
-- appears in a document, and then every citation offset after it is wrong.
-- Catching it needs the check to run always, not only when it would fail.
-- ============================================================================


create or replace function write_document_chunks(
  p_document_id       uuid,
  -- [{ ordinal, text, text_seg, lang, anchor_kind, anchor, page_index,
  --    char_length, citable, quality_flag, content_hash, token_count }, …]
  p_chunks            jsonb,
  p_extractor         text,
  p_extractor_version text,
  p_status            text default 'chunked',
  p_page_count        int  default null,
  p_has_text_layer    boolean default null,
  p_thai_glyph_corrupt boolean default null
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org      uuid;
  v_project  uuid;
  v_written  int := 0;
  c          jsonb;
  v_text     text;
  v_declared int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent reads the corpus; it never adds to it. The cage would not stop
  -- this — SECURITY DEFINER runs outside RLS — so it is restated, exactly as
  -- record_usage() and create_manual_document() do.
  if is_agent() then
    raise exception 'an agent principal cannot write chunks' using errcode = '42501';
  end if;

  if p_status not in ('extracted', 'chunked', 'embedded', 'failed') then
    raise exception 'status % is not a valid post-extraction state', p_status
      using errcode = '22023';
  end if;

  select org_id, project_id into v_org, v_project
  from documents where id = p_document_id;

  if v_org is null then
    raise exception 'no such document' using errcode = '42501';
  end if;

  -- RLS restated: `upd on documents` is
  --   using (project_id = any(visible_project_ids()) and … )
  -- and visible_project_ids() is auth.uid()-keyed, so it answers for the CALLER
  -- even though current_user is now the table owner.
  if not (v_project = any(visible_project_ids())) then
    raise exception 'that document is not available to you' using errcode = '42501';
  end if;

  /*
    Replace, do not merge. See the header: an upsert would strand surplus
    ordinals from a longer previous run, and a stranded chunk is text that is no
    longer in the document but is still retrievable and still citable.
  */
  delete from chunks where document_id = p_document_id;

  for c in select * from jsonb_array_elements(coalesce(p_chunks, '[]'::jsonb))
  loop
    v_text := c ->> 'text';
    if v_text is null or length(btrim(v_text)) = 0 then
      continue;                       -- an empty chunk cites nothing
    end if;

    /*
      THE OFFSET ASSERTION. The caller sends what Array.from(text).length gave
      it; Postgres counts codepoints with char_length(). A disagreement means
      the caller counted UTF-16 code units, and every offset it derived is
      suspect — so the whole document fails rather than storing anchors nobody
      can trust.
    */
    v_declared := (c ->> 'char_length')::int;
    if v_declared is null then
      raise exception 'chunk % has no char_length; the ingest worker must send Array.from(text).length',
        c ->> 'ordinal' using errcode = '22023';
    end if;
    if v_declared <> char_length(v_text) then
      raise exception
        'char_length disagreement on chunk %: caller says %, Postgres says %. Count codepoints with Array.from(text).length, never String.length.',
        c ->> 'ordinal', v_declared, char_length(v_text)
        using errcode = '22023';
    end if;

    /*
      Segmentation sanity, not segmentation — Postgres has no Thai segmenter and
      cannot do this itself. What it CAN catch is the failure that is otherwise
      silent: Thai text handed over with text_seg identical to text and no word
      boundaries in it. That yields exactly one lexeme and ts_rank returns 0
      forever, with no error anywhere.
    */
    if v_text ~ '[฀-๿]'                                  -- guard-allow:no-thai-in-ui
       and coalesce(c ->> 'text_seg', v_text) = v_text
       and position(' ' in coalesce(c ->> 'text_seg', '')) = 0 then
      raise exception
        'chunk % is Thai but text_seg carries no word boundaries. Segment it with Intl.Segmenter(''th'') — the same segmenter the query side uses.',
        c ->> 'ordinal' using errcode = '22023';
    end if;

    insert into chunks (
      org_id, project_id, document_id, ordinal,
      text, text_seg, lang,
      anchor_kind, anchor, page_index,
      citable, quality_flag,
      char_length, token_count, content_hash
    ) values (
      v_org, v_project, p_document_id, (c ->> 'ordinal')::int,
      v_text,
      c ->> 'text_seg',
      coalesce(c ->> 'lang', 'und'),
      c ->> 'anchor_kind',
      coalesce(c -> 'anchor', '{}'::jsonb),
      (c ->> 'page_index')::int,
      -- A glyph-corrupted run may INFORM an answer and must never be QUOTED.
      -- Defaulting citable to false on a corrupt flag means forgetting to pass
      -- it errs toward silence rather than toward a bad quotation.
      coalesce((c ->> 'citable')::boolean, c ->> 'quality_flag' is distinct from 'glyph_corrupt'),
      c ->> 'quality_flag',
      v_declared,
      (c ->> 'token_count')::int,
      c ->> 'content_hash'
    );

    v_written := v_written + 1;
  end loop;

  update documents
     set status               = p_status,
         extractor            = coalesce(p_extractor, extractor),
         extractor_version    = coalesce(p_extractor_version, extractor_version),
         page_count           = coalesce(p_page_count, page_count),
         has_text_layer       = coalesce(p_has_text_layer, has_text_layer),
         thai_glyph_corrupt   = coalesce(p_thai_glyph_corrupt, thai_glyph_corrupt),
         last_error           = null,
         claimed_at           = null
   where id = p_document_id;

  return v_written;
end $$;

grant execute on function write_document_chunks(
  uuid, jsonb, text, text, text, int, boolean, boolean
) to authenticated;


-- ----------------------------------------------------------------------------
-- Record a failure without losing the reason.
--
-- Separate from the writer because a failed extraction writes NO chunks, and
-- routing it through the same function would mean a code path where the whole
-- point of the function — writing chunks — is skipped.
-- ----------------------------------------------------------------------------

create or replace function fail_document_extraction(
  p_document_id uuid,
  p_error       text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_project uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if is_agent() then
    raise exception 'an agent principal cannot alter extraction state' using errcode = '42501';
  end if;

  select project_id into v_project from documents where id = p_document_id;
  if v_project is null then
    raise exception 'no such document' using errcode = '42501';
  end if;
  if not (v_project = any(visible_project_ids())) then
    raise exception 'that document is not available to you' using errcode = '42501';
  end if;

  /*
    `attempts` increments here and NOWHERE else. It is what the reaper reads to
    decide whether a document is worth retrying or is permanently stuck, so a
    second writer of it would make that decision on a number neither owns.

    Chunks from a previous successful run are deliberately NOT deleted. A
    document that extracted cleanly last week and fails today should keep
    answering from what it has; replacing a working corpus with an error
    message is the worse of the two failures.
  */
  update documents
     set status     = 'failed',
         last_error = left(coalesce(p_error, 'unknown error'), 2000),
         attempts   = attempts + 1,
         claimed_at = null
   where id = p_document_id;
end $$;

grant execute on function fail_document_extraction(uuid, text) to authenticated;


-- ----------------------------------------------------------------------------
-- Prove it, in the same transaction.
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regprocedure('write_document_chunks(uuid,jsonb,text,text,text,int,boolean,boolean)') is null then
    raise exception '0014 failed: write_document_chunks was not created';
  end if;
  if to_regprocedure('fail_document_extraction(uuid,text)') is null then
    raise exception '0014 failed: fail_document_extraction was not created';
  end if;

  -- The whole reason these functions exist. If a later migration grants INSERT
  -- on chunks, this is where it is noticed.
  if has_table_privilege('authenticated', 'chunks', 'insert')
  or has_table_privilege('authenticated', 'chunks', 'update')
  or has_table_privilege('authenticated', 'chunks', 'delete') then
    raise exception '0014 failed: authenticated can write chunks directly, which defeats the citation guarantee';
  end if;

  raise notice '0014 verified: chunk writer present, chunks still unwritable by users';
end $$;


-- CLAUDE.md: any migration that creates a routine ends with this.
select karant_lock_down_routines();
