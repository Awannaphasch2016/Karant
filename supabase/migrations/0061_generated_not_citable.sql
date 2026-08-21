-- =============================================================================
-- 0061 — KARANT'S OWN OUTPUT MAY INFORM AN ANSWER. IT MAY NEVER BE QUOTED.
-- =============================================================================
--
-- `docs/spec/FACTORY.md` §9 named this the sharpest risk in that document and it
-- has been unsolved since:
--
--   > A factory artifact is a document. Documents get uploaded into projects.
--   > Once ingested it is chunked, embedded and retrievable — and `cite.ts`
--   > will quote it back as a source with a resolvable anchor,
--   > indistinguishable from a clause in a client's TOR.
--   >
--   > That is the product's worst failure mode arriving through a new door. An
--   > AI-drafted sentence, cited as evidence, in an answer about contractual
--   > obligation.
--
-- §9 ends: "If this is not solved before `.docx` output ships, do not ship
-- `.docx` output." Factory V2 has been shipping a ZIP containing six to ten
-- AI-written `.md` files for weeks. Grepped 2026-08-09: `citable = false` was
-- set for OCR-without-coordinates and for captions, and for nothing else.
--
-- This is the same principle as `0036_quarantine` and `0029_caption_writer`:
-- material that may inform an answer and must never be quoted. The mechanism is
-- the one those two use — the flag, not a filter at query time — because
-- `src/lib/answer/cite.ts` already drops an uncitable chunk with the reason
-- `not_citable`, and a citation that is never rendered cannot be argued with.
--
-- -----------------------------------------------------------------------------
-- WHY THE SIGNAL IS THE BANNER AND NOT THE HASH
-- -----------------------------------------------------------------------------
--
-- §9 proposed setting the flag "from the R2 key prefix and the artifact row,
-- both of which the factory controls". That cannot reach this case. Nobody
-- ingests an object by R2 key: a person downloads the archive, unzips it, and
-- uploads `docs/06-decide.md` as an ordinary file. By then the only evidence
-- left is in the bytes.
--
-- And the bytes carry it. Every `.md` Karant composes opens with the AI-draft
-- banner — the README always did, and as of 2026-08-09 every station note does
-- too. So the marker `⚠ AI draft` IS the provenance, it survives the round trip
-- through a ZIP and an upload, and it is the same string `guards` pins to
-- CLAUDE.md character for character.
--
-- The hash is kept as a second rule anyway, for the narrower case where the
-- raw stored artifact is ingested rather than the archived copy. It is exact
-- where it applies; it simply does not apply to the common route, because
-- `composeRepo` prepends the banner and that changes the hash.
--
-- **Neither rule reads anything a model wrote about itself.** One is a string
-- Karant put there; the other is a digest. That is the `asks.reason` principle.
--
-- -----------------------------------------------------------------------------
-- WHY A STATEMENT TRIGGER AND NOT A CHANGE TO write_document_chunks
-- -----------------------------------------------------------------------------
--
-- `0014` is the only way a chunk is written, so it is the obvious host. It is
-- also two hundred lines that would have to be retyped to be replaced, and a
-- transcription error there is silent.
--
-- A per-ROW trigger would work only by accident: it would have to see the
-- banner before it could force the flag, so it would depend on chunk 0 being
-- inserted first. It is, today, because `0014` loops in ordinal order — which
-- is exactly the kind of thing that is true until somebody reorders a loop.
--
-- A STATEMENT trigger with a transition table sees every chunk of the insert at
-- once, so it decides on the document and then forces the flag across all of
-- them regardless of order. It also cannot be bypassed by a future writer that
-- does not go through `0014`.

alter table documents
  add column if not exists origin text not null default 'uploaded'
    check (origin in ('uploaded', 'karant_generated'));

comment on column documents.origin is
  'Where this document came from. karant_generated means Karant composed it — '
  'every chunk is forced citable = false by karant_flag_generated_chunks(), so '
  'it may inform an answer and can never be quoted as evidence. FACTORY.md §9.';

-- Documents already ingested cannot be reclassified by this migration: their
-- text is in `chunks`, so the same test can be applied to what is already
-- stored. Done once, here, rather than left as a gap that only new uploads
-- close.
update documents d
   set origin = 'karant_generated'
 where d.origin <> 'karant_generated'
   and exists (
     select 1 from chunks c
      where c.document_id = d.id
        and c.text like '%⚠ AI draft%'                   -- guard-allow:no-thai-in-ui
   );

update chunks c
   set citable = false
  from documents d
 where c.document_id = d.id
   and d.origin = 'karant_generated'
   and c.citable;

create or replace function karant_flag_generated_chunks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  /*
    1. DECIDE ABOUT THE DOCUMENT.

    The marker is a string Karant itself wrote into the file. The hash rule
    covers the raw artifact being ingested directly, which the marker rule does
    not, because `composeRepo` prepends the banner and that changes the digest.
  */
  update public.documents d
     set origin = 'karant_generated'
   where d.origin <> 'karant_generated'
     and d.id in (select n.document_id from new_rows n)
     and (
       exists (
         select 1 from new_rows n
          where n.document_id = d.id
            and n.text like '%⚠ AI draft%'               -- guard-allow:no-thai-in-ui
       )
       or (
         d.sha256 is not null
         and exists (
           select 1 from public.workflow_artifacts wa
            where wa.org_id = d.org_id
              and wa.sha256 = d.sha256
         )
       )
     );

  /*
    2. FORCE THE FLAG ON EVERY CHUNK OF SUCH A DOCUMENT.

    Not only the chunk carrying the banner. The banner appears once, at the top
    of the file; every paragraph below it is equally Karant's own draft, and
    quoting paragraph nine as though it were a client's clause is the failure
    this exists to prevent.

    Scoped to the documents this statement touched, so the cost is proportional
    to the insert rather than to the table.
  */
  update public.chunks c
     set citable = false
    from public.documents d
   where c.document_id = d.id
     and d.origin = 'karant_generated'
     and c.citable
     and c.document_id in (select n.document_id from new_rows n);

  return null;
end;
$$;

comment on function karant_flag_generated_chunks() is
  'AFTER INSERT statement trigger on chunks. Marks a document as Karant-'
  'generated when its text carries the AI-draft banner or its hash matches a '
  'workflow artifact, then forces citable = false on every chunk of it. '
  'FACTORY.md §9. Statement-level with a transition table so the decision does '
  'not depend on chunk 0 being inserted first.';

drop trigger if exists chunks_flag_generated on chunks;
create trigger chunks_flag_generated
after insert on chunks
referencing new table as new_rows
for each statement
execute function karant_flag_generated_chunks();

-- `0011`: `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE ON ROUTINES FROM PUBLIC`
-- does not stop a NEW function carrying the built-in PUBLIC EXECUTE grant on
-- this database. Measured twice in that migration's header; `db-checks` check 7
-- fails if this line is forgotten.
select karant_lock_down_routines();
