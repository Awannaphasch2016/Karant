-- ============================================================================
-- Karant — 0002_search.sql
-- Retrieval and the coverage gate, as database functions.
--
-- These are SECURITY INVOKER (the default). That is deliberate and load-bearing:
-- every RLS policy in 0001 applies to the caller, so the same function is safe
-- to expose to the web app, to the MCP server, and to an agent token — the
-- database decides what each principal may see, not the calling code.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- THE COVERAGE GATE
-- Called BEFORE retrieval, never after. A system that searches first and checks
-- second will always find a reason to answer.
-- ----------------------------------------------------------------------------
create or replace function check_coverage(p_project_id uuid)
returns table (
  ready              boolean,
  reason             text,
  missing_files      text[],
  docs_total         bigint,
  docs_embedded      bigint,
  critical_total     bigint,
  critical_embedded  bigint,
  fragments          text[]
)
language sql stable
as $$
  with d as (
    select *
    from documents
    where project_id = p_project_id
      and status <> 'skipped_duplicate'
  ),
  agg as (
    select
      count(*)                                                        as docs_total,
      count(*) filter (where status = 'embedded')                     as docs_embedded,
      count(*) filter (where doc_type in ('sow','contract','tor','cost_sheet'))
                                                                      as critical_total,
      count(*) filter (where doc_type in ('sow','contract','tor','cost_sheet')
                         and status = 'embedded')                     as critical_embedded,
      coalesce(array_agg(filename order by filename)
        filter (where doc_type in ('sow','contract','tor','cost_sheet')
                  and status <> 'embedded'), '{}')                    as missing_files,
      coalesce(array_agg(filename || coalesce(' — ' || fragment_note, '')
        order by filename) filter (where is_fragment), '{}')          as fragments
    from d
  )
  select
    (critical_total = 0 or critical_embedded = critical_total) as ready,
    case
      when docs_total = 0
        then 'no_documents'
      when critical_total = 0
        then 'no_commercial_documents_uploaded'
      when critical_embedded < critical_total
        then 'commercial_documents_not_ready'
      else 'ok'
    end                                                        as reason,
    missing_files, docs_total, docs_embedded,
    critical_total, critical_embedded, fragments
  from agg;
$$;

comment on function check_coverage(uuid) is
  'ready=false means the answer path must refuse commercial questions and name '
  'missing_files back to the user. reason=no_commercial_documents_uploaded is '
  'NOT the same as ok: it means nothing that could answer a contract question '
  'was ever uploaded. Reporting absence-of-clause as absence-of-obligation is '
  'the worst output this product can produce.';


-- ----------------------------------------------------------------------------
-- HYBRID RETRIEVAL — dense + lexical, fused with Reciprocal Rank Fusion.
--
-- p_query_seg MUST be the query already run through Intl.Segmenter('th') and
-- space-joined, using the SAME segmenter the ingest worker used. Passing raw
-- Thai here makes the lexical leg return nothing, silently, with no error.
--
-- p_embedding may be null — the function then runs lexical-only, which is the
-- correct v0 behaviour before an embedding provider is wired up.
-- ----------------------------------------------------------------------------
create or replace function search_chunks(
  p_project_ids  uuid[],
  p_query_seg    text,
  p_embedding    vector(1024) default null,
  p_limit        int default 8,
  p_candidates   int default 50,
  p_per_doc_cap  int default 2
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
language sql stable
as $$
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
           row_number() over (
             order by ts_rank_cd(c.fts, websearch_to_tsquery('simple', p_query_seg)) desc
           ) as rnk
    from chunks c
    where c.project_id = any(p_project_ids)
      and p_query_seg is not null
      and c.fts @@ websearch_to_tsquery('simple', p_query_seg)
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
$$;

comment on function search_chunks is
  'Set `set local hnsw.iterative_scan = relaxed_order;` in the same transaction '
  'when p_embedding is non-null. Every query here is filtered by project, and '
  'without iterative scan a filtered HNSW search returns a handful of rows '
  'where the caller expects a full candidate set.';


-- ----------------------------------------------------------------------------
-- PRECEDENT LOOKUP — "have we decided this before?"
-- Never crosses a client boundary. That is not a setting.
-- ----------------------------------------------------------------------------
create or replace function find_precedent(
  p_client_id      uuid,
  p_project_id     uuid,
  p_decision_point text,
  p_risk_key       text default ''
)
returns table (
  id           uuid,
  display_no   int,
  question     text,
  outcome      text,
  rationale    text,
  resolved_at  timestamptz,
  same_project boolean
)
language sql stable
as $$
  select d.id, d.display_no, d.question, d.outcome, d.rationale, d.resolved_at,
         (d.project_id = p_project_id) as same_project
  from decisions d
  where d.client_id      = p_client_id       -- hard boundary
    and d.decision_point = p_decision_point
    and (p_risk_key = '' or d.risk_key = p_risk_key)
    and d.status         = 'accepted'
    and d.superseded_by is null
  order by (d.project_id = p_project_id) desc, d.resolved_at desc
  limit 3;
$$;


grant execute on function check_coverage(uuid)                              to authenticated;
grant execute on function search_chunks(uuid[], text, vector, int, int, int) to authenticated;
grant execute on function find_precedent(uuid, uuid, text, text)            to authenticated;
