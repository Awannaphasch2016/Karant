/*
  0033 — the lexical leg ORs its terms instead of ANDing them.

  ---------------------------------------------------------------------------
  WHAT WAS WRONG, AND WHY NOTHING CAUGHT IT
  ---------------------------------------------------------------------------

  `0002` built the lexical half as:

      c.fts @@ websearch_to_tsquery('simple', p_query_seg)

  `websearch_to_tsquery` joins space-separated terms with AND. `p_query_seg` is
  a SEGMENTED THAI SENTENCE, so a ten-word question becomes ten lexemes and the
  clause demands all ten in a single chunk. Measured on the buoy project:

      individual tokens        2-7 chunks each
      the whole question (AND) 0
      the same terms with |    14 of 21
      AND across the corpus    0

  Segmentation was working perfectly. That is what made it hard to see: the
  tokens are clean, and then they are made unsatisfiable together.

  It survived because the only questions ever measured against it were the
  machine-drafted ones, which are verbatim slices of their own passages — S0
  measured their vocabulary leak at 100%. A question copied out of a chunk DOES
  contain every token of that chunk, so AND matched, and recall@8 read 84%.
  Two defects hiding each other: the leak made retrieval look healthy, and the
  AND meant only leaky questions could ever have worked.

  ---------------------------------------------------------------------------
  WHY OR IS CORRECT HERE, NOT MERELY LOOSER
  ---------------------------------------------------------------------------

  This is one leg of a hybrid search whose results are fused by RRF. Its job is
  to RANK by lexical overlap, not to filter — `ts_rank_cd` already scores a
  chunk matching six terms above one matching two, and the dense leg and the
  per-document cap constrain the rest. AND turns a ranking function into a
  conjunctive filter, which is a different tool for a different problem.

  ---------------------------------------------------------------------------
  BUILT WITH `plainto_tsquery` PER TOKEN, NOT BY STRING CONCATENATION
  ---------------------------------------------------------------------------

  The obvious implementation is `to_tsquery('simple', replace(q, ' ', ' | '))`.
  It is also an injection: `to_tsquery` PARSES its argument, so a token
  containing `&`, `!`, `(` or `:` raises a syntax error and takes the query with
  it. `plainto_tsquery` escapes instead of parsing, and `tsquery || tsquery` is
  OR — so each token is made safe on its own and then combined by the type
  system rather than by string building.

  Redefining a function from the frozen 0001-0011 range, raised and approved
  rather than done quietly. The behaviour it changes was never a decision
  anyone made: it is `websearch_to_tsquery`'s default meeting Thai
  segmentation, and 0002's own comment does not mention AND.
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
    matches everything.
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
  -- Without this, the 141-page user manual (36.3% exact-repeat segments) wins
  -- every slot for any query containing บันทึก, แสดงผล or ข้อมูล.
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
  'Hybrid dense+lexical retrieval, RRF k=60, per-document cap. The lexical leg ORs its terms — see 0033 for why AND was wrong for segmented Thai.';

/*
  Required by CLAUDE.md: any migration creating a routine ends here, because
  `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE ON ROUTINES FROM PUBLIC` does not
  stop a redefined function carrying the built-in PUBLIC EXECUTE grant on this
  database. `npm run db-checks` check 7 fails if it is missing.
*/
select karant_lock_down_routines();
