-- ============================================================================
-- 0012 — MANUAL ENTRY
--
-- SPRINTS.md S2 item 5, and the acceptance criterion: "Manual entry creates a
-- `documents` row AND persists the body, skips extraction, and is searchable."
--
-- ----------------------------------------------------------------------------
-- WHY THIS IS A FUNCTION AND NOT AN INSERT
-- ----------------------------------------------------------------------------
--
-- `chunks` has exactly one policy — `sel` — and exactly one grant — SELECT.
-- There is no INSERT for anybody, and that is not an oversight to be corrected
-- by this migration.
--
-- A chunk is what an answer CITES. It carries the verbatim Thai the product
-- quotes, and the anchor that resolves to a page and clause in a real file.
-- Making `chunks` writable by a signed-in user would mean a user could
-- fabricate a passage and attribute it to a government document, and every
-- downstream citation check would pass because the row is genuinely there.
-- "Every answer resolves to a page, clause or cell in a real file" survives
-- only while nothing but the ingest path can write one.
--
-- So manual entry goes through a SECURITY DEFINER function, which is a
-- deliberate hole in RLS and therefore restates every constraint the policies
-- would have applied. Same discipline as `record_usage()` in 0010: `postgres`
-- owns these tables and carries rolbypassrls, so RLS does not apply inside.
--
-- ----------------------------------------------------------------------------
-- WHY text_seg IS AN ARGUMENT AND NOT COMPUTED HERE
-- ----------------------------------------------------------------------------
--
-- Postgres has no Thai text-search configuration and no word segmenter. An
-- unsegmented Thai sentence becomes ONE lexeme and `ts_rank` returns 0 — with
-- no error, no warning, and no way to notice except a search that finds
-- nothing. Segmentation must happen in JavaScript, with `Intl.Segmenter('th')`,
-- and it must be the SAME segmenter the query side uses.
--
-- This function cannot do it, so it demands it, and refuses input that has
-- obviously not been through one.
--
-- ----------------------------------------------------------------------------
-- THE OFFSET ASSERTION, ENFORCED AT THE BOUNDARY
-- ----------------------------------------------------------------------------
--
-- CLAUDE.md: "Offsets via Array.from(), not String.length. Assert
-- Array.from(text).length === char_length(text) at ingest."
--
-- `p_char_length` is that assertion made mandatory. The caller sends what
-- `Array.from(text).length` gave it; this compares against Postgres's
-- `char_length()` and RAISES on disagreement. A mismatch means the caller
-- counted UTF-16 code units instead of codepoints, which is invisible in
-- English and shifts every citation offset in Thai — the defect presents as
-- "the highlighter is slightly off" months later.
-- ============================================================================


create or replace function create_manual_document(
  p_project_id  uuid,
  p_title       text,
  p_body        text,
  p_body_seg    text,
  p_char_length int,
  p_tags        text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_org  uuid;
  v_doc  uuid := gen_random_uuid();
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent must never author a citable chunk. It reads the corpus; it does
  -- not add to it. The cage would not stop this, because SECURITY DEFINER runs
  -- outside RLS — so it is restated, exactly like record_usage() does.
  if is_agent() then
    raise exception 'an agent principal cannot create documents' using errcode = '42501';
  end if;

  if p_title is null or length(btrim(p_title)) < 2 then
    raise exception 'a manual entry needs a subject of at least 2 characters' using errcode = '22023';
  end if;
  if p_body is null or length(btrim(p_body)) < 1 then
    raise exception 'a manual entry needs a body' using errcode = '22023';
  end if;

  -- RLS restated: the INSERT policy on documents is
  --   with check (project_id = any(visible_project_ids()))
  -- and visible_project_ids() is auth.uid()-keyed, so it answers for the
  -- CALLER even though current_user is now the owner.
  if not (p_project_id = any(visible_project_ids())) then
    raise exception 'that project is not available to you' using errcode = '42501';
  end if;

  select org_id into v_org from projects where id = p_project_id;
  if v_org is null then
    raise exception 'no such project' using errcode = '42501';
  end if;

  -- The offset assertion. See the header.
  if p_char_length is distinct from char_length(p_body) then
    raise exception
      'char_length disagreement: caller says %, Postgres says %. Count codepoints with Array.from(text).length, never String.length.',
      p_char_length, char_length(p_body)
      using errcode = '22023';
  end if;

  /*
    Segmentation sanity, not segmentation. This cannot verify that
    Intl.Segmenter ran, but it CAN catch the case that silently destroys Thai
    retrieval: a Thai body handed over with no segmentation at all, where
    text_seg is byte-identical to text and contains no spaces. That yields one
    lexeme and a permanent ts_rank of 0.
  */
  if p_body_seg is null or length(btrim(p_body_seg)) = 0 then
    raise exception 'text_seg is required — segment the body with Intl.Segmenter(''th'')'
      using errcode = '22023';
  end if;
  if p_body ~ '[฀-๿]'                 -- guard-allow:no-thai-in-ui
     and p_body_seg = p_body
     and position(' ' in p_body_seg) = 0 then
    raise exception
      'this body is Thai but text_seg is identical to text and contains no word boundaries. Postgres has no Thai segmenter; an unsegmented Thai chunk is one lexeme and ts_rank returns 0 forever.'
      using errcode = '22023';
  end if;

  /*
    status = 'chunked', NOT 'embedded'.

    There is nothing left to extract — that is what "skips extraction" means —
    but there is no embedding either, and claiming one would make
    check_coverage() report a readiness the corpus does not have. 'chunked' is
    the honest state: the lexical leg of search_chunks() works on text_seg
    immediately, and S3's embedder picks the row up by looking for exactly this
    status.

    doc_type 'note' maps to sensitivity 0 via sensitivity_for_doc_type(), so a
    manual note is visible to every clearance. That is right for a note and
    would be wrong for anything commercial, which is why doc_type is not an
    argument here.
  */
  insert into documents (
    id, org_id, project_id, source_type,
    sha256, storage_key,
    filename, mime, size_bytes,
    doc_type, title, tags, status,
    extractor, extractor_version,
    has_text_layer, page_count,
    created_by
  ) values (
    v_doc, v_org, p_project_id, 'manual',
    null, null,                                  -- no object; nothing to dedupe
    btrim(p_title), 'text/plain', octet_length(p_body),
    'note', btrim(p_title), coalesce(p_tags, '{}'), 'chunked',
    'manual', 'v0',
    true, null,
    (select auth.uid())
  );

  insert into chunks (
    org_id, project_id, document_id, ordinal,
    text, text_seg, lang,
    anchor_kind, anchor,
    char_length, citable
  ) values (
    v_org, p_project_id, v_doc, 1,
    p_body, p_body_seg,
    case when p_body ~ '[฀-๿]' then 'th' else 'en' end,  -- guard-allow:no-thai-in-ui
    'manual', jsonb_build_object('kind', 'manual', 'title', btrim(p_title)),
    p_char_length,
    -- A human typed it and it is stored verbatim, so it may be quoted. Unlike a
    -- glyph-corrupted PDF run, there is no extraction step to have damaged it.
    true
  );

  return v_doc;
end $$;

-- One signature. `p_tags` has a default, so the function may be CALLED with
-- five arguments, but it is still declared with six — granting the five-arg
-- form fails with "function does not exist".
grant execute on function create_manual_document(uuid, text, text, text, int, text[]) to authenticated;


-- ----------------------------------------------------------------------------
-- Prove it, in the same transaction.
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regprocedure('create_manual_document(uuid,text,text,text,int,text[])') is null then
    raise exception '0012 failed: create_manual_document was not created';
  end if;

  if not has_function_privilege('authenticated',
       'create_manual_document(uuid,text,text,text,int,text[])', 'execute') then
    raise exception '0012 failed: authenticated cannot execute create_manual_document';
  end if;

  -- chunks must STILL be unwritable directly. If a future migration grants
  -- INSERT there, this is where it gets noticed.
  if has_table_privilege('authenticated', 'chunks', 'insert') then
    raise exception '0012 failed: authenticated can INSERT into chunks directly, which defeats the point of this function';
  end if;

  raise notice '0012 verified: manual entry function present, chunks still SELECT-only';
end $$;


-- CLAUDE.md: any migration that creates a routine ends with this. ALTER DEFAULT
-- PRIVILEGES does not stop a new function carrying the built-in PUBLIC EXECUTE
-- grant on this database — measured twice in 0011's header.
select karant_lock_down_routines();
