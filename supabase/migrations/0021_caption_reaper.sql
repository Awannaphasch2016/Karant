-- ============================================================================
-- 0021 — the reaper covers `captioning` as well as `extracting`
-- ============================================================================
--
-- SPRINTS.md S4: "A document stuck in `extracting` OR `captioning` past its
-- timeout is failed by the reaper with a distinct reason."
--
-- `0015` reaps `extracting` only. `captioning` has been a legal status since
-- `0001` and nothing has ever released one — a document whose captioning worker
-- died sits there permanently, exactly as a document stalled at `chunked` did
-- until `0019`. That one was found on the real corpus after thirteen drains
-- reported a clean run over a document absent from every search. This is the
-- same shape, caught before it could happen rather than after.
--
-- ----------------------------------------------------------------------------
-- THREE THINGS THAT ARE NOT THE SAME AS THE EXTRACTION CASE
-- ----------------------------------------------------------------------------
--
-- 1. A REAPED `captioning` ROW RESUMES; IT DOES NOT RESTART.
--
--    `0015` sends a stale `extracting` row to `pending`, which is right: the
--    parse never finished, so it must run again. Sending a stale `captioning`
--    row to `pending` would be wrong, and expensively so — the pages have
--    already been through Azure at ~$0.01 each, and `pending` re-parses from
--    R2 and re-pays for all of it.
--
--    SPRINTS.md S4 is explicit: "Re-chunking re-pays NEITHER extraction NOR
--    captioning." So a stale `captioning` row returns to `extracted`, which is
--    the state it was in before captioning began. The Azure result is already
--    persisted under `(sha256, extractor_version)`; nothing needs re-buying.
--
-- 2. THE LEASE IS LONGER.
--
--    Captioning is N model calls over N surviving images, not one parse. A
--    ten-minute lease that fits a PDF would reap a healthy captioning run
--    mid-flight, and a reaped-but-still-running worker is worse than a stuck
--    one: two workers then caption the same images and both bill for it.
--
-- 3. THE REASON IS DISTINCT, AND THAT IS THE POINT OF THE BOX.
--
--    "Extraction did not finish" on a document that parsed perfectly and died
--    captioning sends whoever reads it to the wrong half of the pipeline. The
--    text says which stage, and the ledger says what it had already cost.
-- ============================================================================


-- Longer than the extraction lease, for the reason in note 2 above. Separate
-- function rather than a multiplier so it can be tuned from the measured
-- captioning time on the real corpus without touching extraction's.
create or replace function karant_captioning_lease()
returns interval language sql immutable as $$ select interval '30 minutes' $$;

comment on function karant_captioning_lease() is
  'Lease for the captioning stage. Longer than karant_extraction_lease() because captioning is N model calls, not one parse — reaping a live captioning worker makes two workers caption the same images and bill twice.';


create or replace function reap_stale_claims()
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_reaped int;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  /*
    Scoped to what the caller can see. A reaper that reset every stuck row in
    the database would be a cross-tenant write dressed as maintenance — and
    because this is SECURITY DEFINER, RLS would not have stopped it.

    `attempts` increments on reap, because a row whose worker died IS an
    attempt. Without that, a document that reliably kills its worker is
    reclaimed forever and never reaches the attempt ceiling.

    Both stages in ONE statement rather than two. Two statements would be two
    `row_count` reads and a caller that sees only the second — and a reaper
    reporting "0 reaped" while it reaped four is precisely the kind of
    confidently wrong number this repo has been bitten by before.
  */
  with stale as (
    select id, status from documents
     where claimed_at is not null
       and project_id = any(visible_project_ids())
       and (
            (status = 'extracting' and claimed_at < now() - karant_extraction_lease())
         or (status = 'captioning' and claimed_at < now() - karant_captioning_lease())
       )
     for update skip locked
  )
  update documents d
     set status     = case
                        -- The ceiling applies to both stages: a document that
                        -- reliably kills its worker stops being retried
                        -- whichever stage it dies in.
                        when d.attempts + 1 >= karant_max_attempts() then 'failed'
                        -- Resume, not restart. See note 1.
                        when stale.status = 'captioning' then 'extracted'
                        else 'pending'
                      end,
         attempts   = d.attempts + 1,
         claimed_at = null,
         last_error = case
                        when d.attempts + 1 >= karant_max_attempts()
                          then case stale.status
                                 when 'captioning'
                                   then 'Captioning did not finish after ' || karant_max_attempts()
                                        || ' attempts. Extraction output is retained; no extraction cost is re-paid.'
                                 else 'Extraction did not finish after ' || karant_max_attempts() || ' attempts.'
                               end
                        else case stale.status
                               when 'captioning'
                                 then 'A previous captioning run did not finish and the claim expired. Returned to extracted — extraction is not re-paid.'
                               else 'A previous extraction did not finish and the claim expired.'
                             end
                      end
    from stale
   where d.id = stale.id;

  get diagnostics v_reaped = row_count;
  return v_reaped;
end $$;

grant execute on function reap_stale_claims() to authenticated;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
