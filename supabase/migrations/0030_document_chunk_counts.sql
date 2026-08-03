-- ============================================================================
-- 0030 — per-document chunk counts, computed in the database
-- ============================================================================
--
-- The project page needs "how many chunks does each document have", and got it
-- by selecting every chunk row and counting in JavaScript. That is wrong in a
-- way that looks right: PostgREST caps a response at 1,000 rows by default, so
-- on this corpus the page read 1,000 of 2,030 chunks and reported the other
-- 1,030 as ZERO.
--
-- The screen then said "20 documents produced no text" — in red, next to
-- documents that had been indexed perfectly well. A count that silently
-- truncates is worse than no count: it accuses the pipeline of losing work it
-- did not lose, and it would have sent someone re-ingesting a corpus that was
-- already complete.
--
-- Counting in SQL has no such cap, is one round trip instead of one per
-- document, and returns the number the database actually holds.
--
-- ----------------------------------------------------------------------------
-- WHY citable IS COUNTED SEPARATELY
-- ----------------------------------------------------------------------------
--
-- Transcriptions and captions are stored `citable = false`: retrievable, never
-- quotable. A single total would hide that a document is present in search only
-- through text that may never be quoted back — which for a scanned contract is
-- the difference between "we have it" and "we can cite it".
-- ============================================================================

create or replace function document_chunk_counts(p_project_id uuid)
returns table (document_id uuid, chunks bigint, citable_chunks bigint)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select k.document_id,
         count(*)::bigint,
         count(*) filter (where k.citable)::bigint
    from chunks k
   where k.project_id = p_project_id
     -- RLS restated: `postgres` owns this table and carries BYPASSRLS, so a
     -- SECURITY DEFINER sees everything unless it says otherwise.
     and k.project_id = any(visible_project_ids())
     -- Clearance applies to a count as much as to a row. A junior who cannot
     -- read a cost sheet must not learn its size from an aggregate.
     and k.sensitivity <= karant_clearance(k.org_id)
   group by k.document_id;
$$;

grant execute on function document_chunk_counts(uuid) to authenticated;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
