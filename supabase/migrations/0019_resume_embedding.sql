-- ============================================================================
-- 0019 — a document stranded at `chunked` must be re-claimable
-- ============================================================================
--
-- THE BUG THIS FIXES, AND HOW IT WAS FOUND
--
-- `embedDocument()` in the drain route returns rather than throws when the
-- embedding provider refuses, on the reasoning — correct, as far as it goes —
-- that text already stored is worth keeping, and:
--
--     "A 429 is the daily Neuron budget, not a defect in this document, and
--      the next drain will pick up where this left off."
--
-- The next drain could not. `claim_next_document()` claimed `status =
-- 'pending'` and nothing else, so the moment a document reached `chunked` it
-- left the queue permanently. The comment described an intention; the schema
-- implemented a dead end.
--
-- Measured on the real 55-document corpus: one file —
-- `WP-SE-IA-04_Software Configuration _GIT Omni Channel .xlsx`, 157 chunks —
-- came out of extraction fine and was refused by Workers AI with
--
--     Max context reached 60416 tokens but model supports only 60000
--
-- and then sat at `chunked`, 157 of 157 chunks unembedded, through thirteen
-- further drain passes that all reported `pending: 0` and a clean run. Nothing
-- was on fire. A backlog of zero was being reported over a document that was
-- silently absent from every vector search — which is the failure mode this
-- product can least afford, because it looks exactly like success.
--
-- The token-budget cause is fixed separately, in `packByTokens`. This migration
-- fixes the part that made it invisible: ANY reason embedding stops short —
-- rate limit, provider outage, a future model's own limits — must leave the
-- document claimable again.
--
-- WHY NOT JUST RESET IT TO `pending`
--
-- Because that discards the extraction. `write_document_chunks` is
-- delete-then-insert, so a re-claimed `pending` document re-parses its PDF from
-- R2 and rebuilds every chunk to get back to where it already was. For the
-- 141-page manual that is real time and real memory for no gain. Claiming the
-- `chunked` row directly resumes at the only step that is outstanding.
--
-- THE STARVATION GUARD
--
-- `attempts < karant_max_attempts()` already bounds this: a document whose
-- embedding fails permanently is retried a bounded number of times and then
-- stops being claimed, exactly as a document that cannot be parsed does. What
-- it must NOT do is spin — so the claim requires an actually-unembedded chunk
-- to exist, and a document with zero chunks (the three scan-only files in this
-- corpus, awaiting OCR in S4) is not claimable at all. There is no work in it
-- to resume, and it must not be mistaken for one there is.
-- ============================================================================

create or replace function claim_next_document(p_project_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- An agent reads the corpus; it does not build it.
  if is_agent() then
    raise exception 'an agent principal cannot claim extraction work' using errcode = '42501';
  end if;

  /*
    `skip locked` is the whole point. Two drains running at once — which Vercel
    makes normal, not exceptional — must take DIFFERENT rows rather than one
    waiting on the other's lock. Without it a second invocation blocks for the
    duration of the first one's transaction and then does the same work.

    Oldest first, so a project does not starve behind a newer upload.
  */
  select d.id into v_id
    from documents d
   where d.attempts < karant_max_attempts()
     and d.source_type <> 'manual'          -- manual entries are already chunked
     and d.storage_key is not null
     and d.project_id = any(visible_project_ids())
     and (p_project_id is null or d.project_id = p_project_id)
     and (
          d.status = 'pending'
          /*
            Resume, not restart. `exists` rather than a join so a document with
            many outstanding chunks is still one row, and so a document with
            NONE — extracted to zero chunks, awaiting OCR — is excluded rather
            than claimed forever over work that does not exist.
          */
          or (d.status = 'chunked'
              and exists (select 1
                            from chunks c
                           where c.document_id = d.id
                             and c.embedding is null))
         )
   order by d.created_at
   for update skip locked
   limit 1;

  if v_id is null then
    return null;
  end if;

  update documents
     set status = 'extracting', claimed_at = now()
   where id = v_id;

  return v_id;
end $$;

/*
  A `chunked` row taken back to `extracting` is now a state the reaper can see,
  and that is intended: if a drain dies mid-embed, `reap_stale_claims()` returns
  the row and the next drain resumes it. `reap_stale_claims` sends a stale
  `extracting` row to `pending`, which for a resumed document means it re-parses
  once — correct but wasteful, and not worth a second state to avoid, because it
  only happens after a process death.
*/

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
