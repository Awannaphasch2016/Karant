-- ============================================================================
-- 0016 — THE EMBEDDING WRITER
--
-- S3 item 7. `chunks` is SELECT-only for every user (0012, asserted by 0013 and
-- 0014), so embeddings arrive the same way text does: through one SECURITY
-- DEFINER function that restates what the missing policies would have enforced.
--
-- ----------------------------------------------------------------------------
-- WHY EMBEDDING IS A SEPARATE WRITE FROM CHUNKING
-- ----------------------------------------------------------------------------
--
-- They fail independently and cost differently.
--
-- Chunking is local CPU and always succeeds or throws. Embedding is a network
-- call to Cloudflare Workers AI, rate-limited by a daily Neuron budget, and can
-- fail for a whole batch while the text is already correct and stored. Folding
-- them into one call would mean a Workers AI outage rolling back good chunks —
-- and re-doing the parse for no reason on retry.
--
-- Split, a document reaches `chunked` and stays useful: the LEXICAL leg of
-- search_chunks() works on `text_seg` with no embedding at all. Dense retrieval
-- arrives when the embedder catches up. That is also why `chunked` and
-- `embedded` are distinct states rather than one.
--
-- ----------------------------------------------------------------------------
-- MATCHED ON ORDINAL, WHICH IS THE NATURAL KEY
-- ----------------------------------------------------------------------------
--
-- `chunks (document_id, ordinal)` is UNIQUE (0001), so a re-run overwrites
-- rather than duplicating. Vercel cron is best-effort in BOTH directions — a
-- run can be skipped silently or fired twice — so an embedding write that is
-- not idempotent will eventually double-count or half-apply.
--
-- A chunk whose ordinal is not in the payload keeps whatever embedding it had.
-- Batches of 128 mean a document is embedded across several calls, and clearing
-- the rest on each call would leave only the last batch embedded.
-- ============================================================================


create or replace function write_chunk_embeddings(
  p_document_id uuid,
  -- [{ "ordinal": 1, "embedding": [0.1, -0.2, …] }, …]
  p_embeddings  jsonb,
  p_model       text default 'bge-m3'
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_project uuid;
  v_written int := 0;
  v_missing int;
  e         jsonb;
  v_dims    int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if is_agent() then
    raise exception 'an agent principal cannot write embeddings' using errcode = '42501';
  end if;

  select project_id into v_project from documents where id = p_document_id;
  if v_project is null then
    raise exception 'no such document' using errcode = '42501';
  end if;
  if not (v_project = any(visible_project_ids())) then
    raise exception 'that document is not available to you' using errcode = '42501';
  end if;

  for e in select * from jsonb_array_elements(coalesce(p_embeddings, '[]'::jsonb))
  loop
    v_dims := jsonb_array_length(e -> 'embedding');

    /*
      1024 OR NOTHING. `chunks.embedding` is `vector(1024)` — BGE-M3's width —
      and pgvector rejects a mismatch, but it rejects it with a message about
      dimensions that says nothing about which model produced them.

      Checking here means a model swap fails on the FIRST chunk with the model
      named, rather than partway through a project with a type error. A model
      swap is a full re-index (PHASE-1 §4: provider routing risks vector-space
      drift), so it needs to be loud.
    */
    if v_dims is distinct from 1024 then
      raise exception
        'embedding for ordinal % has % dimensions, expected 1024. `%` is not BGE-M3, and mixing vector spaces in one index makes every distance meaningless.',
        e ->> 'ordinal', coalesce(v_dims, 0), p_model
        using errcode = '22023';
    end if;

    update chunks
       set embedding       = (e ->> 'embedding')::vector(1024),
           embedding_model = p_model
     where document_id = p_document_id
       and ordinal     = (e ->> 'ordinal')::int;

    if found then v_written := v_written + 1; end if;
  end loop;

  /*
    A document becomes `embedded` only when EVERY chunk has a vector.

    check_coverage() counts `status = 'embedded'` as ready, and the coverage
    gate decides whether the product answers at all. Marking a half-embedded
    document ready would let an answer be built on the chunks that happened to
    make it into the last successful batch — and report full confidence.
  */
  select count(*) into v_missing
    from chunks where document_id = p_document_id and embedding is null;

  if v_missing = 0 then
    update documents set status = 'embedded', embedded_at = now()
     where id = p_document_id and status <> 'embedded';
  end if;

  return v_written;
end $$;

grant execute on function write_chunk_embeddings(uuid, jsonb, text) to authenticated;


-- ----------------------------------------------------------------------------
-- What still needs embedding. Read by the drain to decide whether to continue.
-- ----------------------------------------------------------------------------

create or replace function chunks_awaiting_embedding(p_document_id uuid)
returns table (ordinal int, text_for_embedding text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.ordinal, c.text
  from chunks c
  join documents d on d.id = c.document_id
  where c.document_id = p_document_id
    and c.embedding is null
    and d.project_id = any(visible_project_ids())
  order by c.ordinal;
$$;

grant execute on function chunks_awaiting_embedding(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- Prove it, in the same transaction.
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regprocedure('write_chunk_embeddings(uuid,jsonb,text)') is null
  or to_regprocedure('chunks_awaiting_embedding(uuid)') is null then
    raise exception '0016 failed: a required routine was not created';
  end if;

  -- The column this writes must still be the width the check above asserts.
  if not exists (
    select 1 from information_schema.columns
     where table_name = 'chunks' and column_name = 'embedding'
       and udt_name = 'vector'
  ) then
    raise exception '0016 failed: chunks.embedding is not a pgvector column';
  end if;

  -- And chunks must still be unwritable directly.
  if has_table_privilege('authenticated', 'chunks', 'update') then
    raise exception '0016 failed: authenticated can UPDATE chunks directly';
  end if;

  raise notice '0016 verified: embedding writer present, chunks still unwritable by users';
end $$;


-- CLAUDE.md: any migration that creates a routine ends with this.
select karant_lock_down_routines();
