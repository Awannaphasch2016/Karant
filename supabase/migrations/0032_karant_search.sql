/*
  0032 — `karant_search`: one client per call, asserted server-side.

  ---------------------------------------------------------------------------
  WHAT THIS BLOCKS THAT RLS DOES NOT
  ---------------------------------------------------------------------------

  RLS already answers "may this user see this project" — `search_chunks` runs as
  the invoker, so `chunks` is filtered by `visible_project_ids()` and a stranger's
  corpus is unreachable.

  It does NOT answer "should these projects be searched TOGETHER". A consultant
  assigned to work for two clients can see both, legitimately. Passing both
  project ids in one call is then permitted by every policy in the database, and
  the result is an answer that blends one client's contract with another's —
  cited, plausible, and a confidentiality breach that looks like a feature.

  Cross-PROJECT search is deliberately supported: S5 asks that "what does DMCR
  always require of us?" surface evidence from both DMCR projects. The line is
  the CLIENT, not the project, and nothing in the schema drew it until now.

  ---------------------------------------------------------------------------
  SECURITY INVOKER, ON PURPOSE
  ---------------------------------------------------------------------------

  This adds a restriction; it does not need to bypass one. Running as the caller
  means RLS still decides every row and this function cannot become a way around
  it — the failure mode a SECURITY DEFINER wrapper invites. Every `SECURITY
  DEFINER` in this schema is a deliberate hole that has to restate what policies
  would have enforced; this one is not a hole, so it is not definer.

  A consequence worth naming: a project the caller cannot see simply does not
  appear when the client set is resolved. That is why the count of resolved
  projects is checked against the count requested — otherwise passing one visible
  and one invisible project would silently look like a single-client search.
*/

create or replace function karant_search(
  p_project_ids  uuid[],
  p_query_seg    text,
  p_embedding    vector default null,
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
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_requested int;
  v_resolved  int;
  v_clients   uuid[];
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_project_ids is null or cardinality(p_project_ids) = 0 then
    raise exception 'karant_search needs at least one project' using errcode = '22023';
  end if;

  /*
    DISTINCT first. Passing the same project twice is not an error, and counting
    the raw array would make it look like two projects — which would then fail
    the resolution check below for no reason.
  */
  v_requested := (select count(distinct id) from unnest(p_project_ids) as id);

  select count(distinct p.id), array_agg(distinct p.client_id)
    into v_resolved, v_clients
    from projects p
   where p.id = any(p_project_ids);

  /*
    A project the caller cannot see does not come back from that query at all,
    because RLS filtered it. Without this check, searching {visible_A,
    invisible_B} would resolve to one client and be allowed — the caller would
    get A's evidence and no indication that half their request was discarded.
  */
  if v_resolved <> v_requested then
    raise exception
      'karant_search: % of % project(s) are not available to you',
      v_requested - v_resolved, v_requested
      using errcode = '42501';
  end if;

  /*
    THE ASSERTION THIS FUNCTION EXISTS FOR.

    `array_length` rather than `cardinality` is deliberate: a NULL `client_id`
    would make `array_agg(distinct ...)` return an array containing NULL, and a
    project with no client is not a client boundary anyone has agreed to cross.
  */
  if array_length(v_clients, 1) is distinct from 1 or v_clients[1] is null then
    raise exception
      'karant_search: these projects belong to % different clients. One answer may not draw on two clients'' documents.',
      coalesce(array_length(v_clients, 1), 0)
      using errcode = '42501';
  end if;

  return query
    select * from search_chunks(
      p_project_ids, p_query_seg, p_embedding, p_limit, p_candidates, p_per_doc_cap);
end $$;

comment on function karant_search(uuid[], text, vector, int, int, int) is
  'search_chunks, restricted to a single client. Cross-project is supported; cross-client is refused. See 0032.';

grant execute on function karant_search(uuid[], text, vector, int, int, int) to authenticated;

/*
  Required by CLAUDE.md: a migration that creates a routine ends here, because
  `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE ON ROUTINES FROM PUBLIC` does not
  stop a NEW function carrying the built-in PUBLIC EXECUTE grant on this
  database — measured twice in 0011's header. `npm run db-checks` check 7 fails
  if this line is missing.
*/
select karant_lock_down_routines();
