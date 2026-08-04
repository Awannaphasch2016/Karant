/*
  0036 — text that is not the document's text must not be retrievable.

  ---------------------------------------------------------------------------
  WHAT WAS FOUND, AND HOW
  ---------------------------------------------------------------------------

  Found by opening `/sources/6ec1ec2d…?chunk=8882` and reading the screen. The
  page displayed, as the content of a Statement of Work:

      "I can see this image contains a logo or watermark in the lower right
       portion of the page, but the rest of the page appears to be blank or
       contains no visible text to transcribe."

      "Without being able to read the Thai text clearly, I cannot provide an
       accurate transcription as requested. If you could provide a higher
       resolution or clear…"

  That is the OCR model describing its own difficulty. It was stored as document
  content, embedded, and indexed. Measured across the corpus 2026-08-03:

      pdf_ocr chunks                : 82
      reading as model commentary   : 57
      containing NO Thai at all     : 56
      BOTH, across 2 documents      : 55

      Thai characters recovered:
          16  4.WP-PS-SOW-01_SOW   (28 pages)
          97  1.WP-PS-SOW-01_SOW   (27 pages)
       16255  ขอบเขตงาน (TOR) - Dev.pdf

  The TOR transcribed fine. Both SOWs — the JBIG2 scans — produced essentially
  nothing, and what they produced is prose about blankness.

  ---------------------------------------------------------------------------
  WHY `citable = false` WAS NOT ENOUGH
  ---------------------------------------------------------------------------

  Those chunks were already `citable = false`, so nothing could QUOTE them. But
  `citable = false` means "may inform an answer, never be quoted", and this text
  must not inform anything: it is one model's guesswork about a page it could not
  read, and an answer shaped by it would attribute that guesswork to the client's
  SOW. Retrieval filtered on neither flag — only `embedding is not null` and an
  `fts` match — so these chunks were live candidates for every question.

  ---------------------------------------------------------------------------
  WHY A FLAG AND NOT A DELETE
  ---------------------------------------------------------------------------

  Deleting them would destroy the record that OCR ran, was paid for, and failed
  on these pages — which is exactly the fact that should drive the decision to
  re-run it. Blanking the text does not work either: `fts` is generated as
  `to_tsvector('simple', coalesce(text_seg, text))` and `text` is NOT NULL, so
  clearing `text_seg` merely falls back to `text` and the English commentary
  stays lexically searchable.

  So quarantine becomes something RETRIEVAL understands. The row stays, the
  evidence stays, and `search_chunks` stops offering it.

  ---------------------------------------------------------------------------
  WHY ONLY THIS ONE FLAG IS EXCLUDED
  ---------------------------------------------------------------------------

  Not every quality problem is disqualifying, and treating them alike would be
  wrong in both directions:

    glyph_corrupt        REAL text from the document, wrongly mapped. It should
                         still retrieve and inform; it may never be quoted.
                         Excluding it would silently shrink the corpus by 18%
    low_ocr_confidence   a genuine transcription the model was unsure of
    ocr_no_transcription NOT the document's text at all. Excluded here

  Only `search_chunks` changes. `karant_search` (0032) delegates to it, so the
  single-client assertion and this filter both apply to every caller.
*/

create or replace function search_chunks(
  p_project_ids uuid[],
  p_query_seg   text,
  p_embedding   vector default null,
  p_limit       int default 8,
  p_candidates  int default 50,
  p_per_doc_cap int default 2
)
returns table (
  chunk_id      bigint,
  document_id   uuid,
  filename      text,
  doc_type      text,
  project_id    uuid,
  text          text,
  anchor_kind   text,
  anchor        jsonb,
  page_index    int,
  citable       boolean,
  quality_flag  text,
  score         real
)
language plpgsql
stable
as $$
declare
  v_tsq tsquery := null;
  v_tok text;
  v_one tsquery;
begin
  /*
    One token at a time, each escaped by `plainto_tsquery`, combined with `||`
    which is OR for the tsquery type. A token that yields nothing — punctuation,
    a stray space — is skipped rather than allowed to become an empty query that
    matches everything. See 0033 for why AND was wrong for segmented Thai.
  */
  if p_query_seg is not null then
    foreach v_tok in array regexp_split_to_array(btrim(p_query_seg), '\s+')
    loop
      if btrim(v_tok) <> '' then
        v_one := plainto_tsquery('simple', v_tok);
        if v_one is not null and v_one <> ''::tsquery then
          v_tsq := case when v_tsq is null then v_one else v_tsq || v_one end;
        end if;
      end if;
    end loop;
  end if;

  return query
  with dense as (
    select c.id, row_number() over (order by c.embedding <=> p_embedding) as rnk
    from chunks c
    where c.project_id = any(p_project_ids)
      and p_embedding is not null
      and c.embedding is not null
      -- `is distinct from`, not `<>`: quality_flag is nullable and `<> 'x'` is
      -- NULL for a null flag, which would drop every unflagged chunk.
      and c.quality_flag is distinct from 'ocr_no_transcription'
    order by c.embedding <=> p_embedding
    limit p_candidates
  ),
  lexical as (
    select c.id,
           row_number() over (order by ts_rank_cd(c.fts, v_tsq) desc) as rnk
    from chunks c
    where c.project_id = any(p_project_ids)
      and v_tsq is not null
      and c.fts @@ v_tsq
      and c.quality_flag is distinct from 'ocr_no_transcription'
    limit p_candidates
  ),
  -- RRF with k=60. Rank-based, so it needs no score normalisation between two
  -- legs whose scales have nothing to do with each other.
  fused as (
    select id, sum(w)::real as score
    from (
      select id, 1.0 / (60 + rnk) as w from dense
      union all
      select id, 1.0 / (60 + rnk) as w from lexical
    ) s
    group by id
  ),
  -- No single file may supply more than p_per_doc_cap of the final results.
  ranked as (
    select f.id, f.score, c.document_id,
           row_number() over (partition by c.document_id order by f.score desc) as per_doc
    from fused f
    join chunks c on c.id = f.id
  )
  select
    c.id, c.document_id, d.filename, d.doc_type, c.project_id,
    c.text, c.anchor_kind, c.anchor, c.page_index, c.citable, c.quality_flag,
    r.score
  from ranked r
  join chunks c    on c.id = r.id
  join documents d on d.id = c.document_id
  where r.per_doc <= p_per_doc_cap
  order by r.score desc
  limit p_limit;
end $$;

comment on function search_chunks(uuid[], text, vector, int, int, int) is
  'Hybrid dense+lexical retrieval, RRF k=60, per-document cap. Lexical leg ORs its terms (0033). Chunks flagged ocr_no_transcription are excluded — they are the OCR model describing a page it could not read, not the document (0036).';

select karant_lock_down_routines();
