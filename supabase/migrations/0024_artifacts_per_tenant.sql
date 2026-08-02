-- ============================================================================
-- 0024 — extraction_artifacts is keyed PER TENANT
-- ============================================================================
--
-- Changes a primary key created in 0001. Raised with the product owner on
-- 2026-08-02 as CLAUDE.md requires, and decided: per-tenant cache, no
-- cross-tenant sharing.
--
-- ----------------------------------------------------------------------------
-- THE CONTRADICTION THIS RESOLVES
-- ----------------------------------------------------------------------------
--
-- 0001 gave this table two rules that disagree:
--
--   primary key (sha256, extractor_version)          -- one row per file, GLOBALLY
--   policy sel ... using (is_org_member(org_id))     -- readable PER TENANT
--
-- The key says "one row for everyone"; the policy says "you can only see your
-- own". Both cannot hold, and the way it fails costs money silently:
--
--   1. Client A uploads a government TOR. Azure OCRs it, $0.78, row written
--      with org_id = A.
--   2. Client B uploads the byte-identical file. Published procurement
--      documents are reused across bids, so this is likely, not exotic.
--   3. B looks for a cached artifact. The policy hides A's row, so B sees
--      nothing and correctly decides to pay.
--   4. B pays, then writes its row — and hits a PRIMARY KEY VIOLATION on a row
--      it cannot see, from an org it does not know exists.
--
-- B is left having paid with no record of having paid. Every subsequent
-- re-ingest of that document pays again, forever, and the error message points
-- at nothing B can act on.
--
-- ----------------------------------------------------------------------------
-- WHY PER-TENANT AND NOT A SHARED CACHE
-- ----------------------------------------------------------------------------
--
-- A shared cache is the cheaper option and was rejected on purpose. It would
-- mean one client's paid extraction is served to another, and a security
-- questionnaire asking "is any of our data shared with your other customers"
-- would need a nuanced answer. These are Thai government procurement documents;
-- nuance there is expensive, and the saving is a few dollars a year.
--
-- It also matches how the rest of the schema already thinks. `documents`
-- dedupes on `unique (org_id, sha256)` — per org, deliberately. An artifact
-- derived from a document should not be scoped more broadly than the document
-- it came from.
--
-- ----------------------------------------------------------------------------
-- SAFE TO RUN
-- ----------------------------------------------------------------------------
--
-- Measured before writing this: the table holds ZERO rows and has NO inbound
-- foreign keys. Nothing has ever written to it — the artifact-persistence path
-- is still S4 work in progress — so there is no data to migrate and no
-- dependent constraint to rebuild.
--
-- Had there been rows, widening a primary key would still be safe in this
-- direction: every existing (sha256, extractor_version) pair remains unique
-- once org_id is prepended, because it was unique globally to begin with.
-- ============================================================================

alter table extraction_artifacts
  drop constraint extraction_artifacts_pkey;

alter table extraction_artifacts
  add constraint extraction_artifacts_pkey
  primary key (org_id, sha256, extractor_version);

/*
  The lookup index that the OLD primary key used to provide.

  Dropping a primary key drops its index with it. The cache read is
  "do I already have this file, at this extractor version, for MY org" — which
  the new key serves directly as a prefix scan. But a re-ingest that has the
  sha and not the org (a maintenance script, a future dedupe report) would now
  scan the table, so the content-keyed lookup is kept explicitly and non-unique.

  Non-unique is the whole point: two orgs holding the same bytes is now a
  legitimate state rather than a constraint violation.
*/
create index if not exists extraction_artifacts_content
  on extraction_artifacts (sha256, extractor_version);

comment on constraint extraction_artifacts_pkey on extraction_artifacts is
  'Per-tenant. Two orgs may hold their own artifact for byte-identical input: a shared cache would serve one client''s paid extraction to another. Decided 2026-08-02, see 0024.';
