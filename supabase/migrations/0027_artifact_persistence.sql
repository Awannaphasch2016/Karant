-- ============================================================================
-- 0027 — recording and finding a persisted extractor artifact
-- ============================================================================
--
-- S4 step 2: *"Persist raw extractor output to R2 before parsing it, keyed on
-- (sha256, extractor_version)."* `0001` created the table, `0024` made its key
-- per-tenant. Nothing has ever written to it.
--
-- ----------------------------------------------------------------------------
-- WHY "BEFORE PARSING IT" IS THE WHOLE POINT
-- ----------------------------------------------------------------------------
--
-- The obvious order is: call Azure, parse the response, store the chunks. If
-- parsing throws — a shape the parser has not seen, a page with no lines, an
-- encoding surprise — the response is gone and the page is re-analysed at
-- $0.01 to try again. Every parser fix during development costs another full
-- pass over the corpus.
--
-- Storing the RAW response first makes the parser replayable against exactly
-- the bytes that were paid for. `extractor_version` is the other half of the
-- key precisely so a parser change can be re-run against retained output
-- rather than re-bought.
--
-- ----------------------------------------------------------------------------
-- WHY THE WRITE IS IDEMPOTENT AND THE READ IS ORG-SCOPED
-- ----------------------------------------------------------------------------
--
-- Idempotent because two drains can claim different documents that happen to
-- hold identical bytes — the corpus already contains 61 files that dedupe to
-- 56, so this is the normal case rather than a race to guard against. The
-- second writer finding a row is success, not conflict.
--
-- Org-scoped because that is what `0024` decided: a shared cache would serve
-- one client's paid extraction to another. The read therefore answers "do I
-- have this", never "does anyone have this" — and a caller that finds nothing
-- pays, which is correct.
-- ============================================================================

/*
  Record an artifact. Returns TRUE when this call created the row, FALSE when
  one already existed.

  The return value matters: it is how a caller distinguishes "I paid and stored
  it" from "someone already had it", and only the first should write a
  usage_ledger line.
*/
create or replace function record_extraction_artifact(
  p_org_id            uuid,
  p_sha256            text,
  p_extractor_version text,
  p_r2_key            text,
  p_page_count        int default null,
  p_bytes             bigint default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_created boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- RLS restated. `postgres` owns this table and carries BYPASSRLS, so a
  -- SECURITY DEFINER is a deliberate hole; without this any authenticated user
  -- could write cache entries into any tenant.
  if not is_org_member(p_org_id) then
    raise exception 'not a member of org %', p_org_id using errcode = '42501';
  end if;

  -- The agent cage: an agent reads the corpus, it does not build or bill it.
  if is_agent() then
    raise exception 'an agent principal cannot record extraction artifacts'
      using errcode = '42501';
  end if;

  if p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'sha256 must be 64 lower-case hex characters, got %',
      left(coalesce(p_sha256, '<null>'), 80) using errcode = '22023';
  end if;

  /*
    `extractor_version` is half the cache key. A blank one would collapse every
    version of every parser into a single entry and serve stale output after a
    parser change — the exact failure this key exists to prevent.
  */
  if p_extractor_version is null or btrim(p_extractor_version) = '' then
    raise exception 'extractor_version is required — it is half the cache key'
      using errcode = '22023';
  end if;

  insert into extraction_artifacts
    (org_id, sha256, extractor_version, r2_key, page_count, bytes)
  values
    (p_org_id, p_sha256, btrim(p_extractor_version), p_r2_key, p_page_count, p_bytes)
  on conflict (org_id, sha256, extractor_version) do nothing;

  get diagnostics v_created = row_count;
  return v_created;
end $$;


/*
  Find a persisted artifact for THIS org.

  Answers "do I already have this", never "does anyone". A caller that finds
  nothing pays for the extraction, which after 0024 is the correct outcome even
  when another tenant holds identical bytes.

  SECURITY DEFINER with membership restated, rather than relying on the SELECT
  policy, so the reason a lookup returns nothing is a membership decision made
  here rather than an empty result set that could equally mean "not cached".
*/
create or replace function find_extraction_artifact(
  p_org_id            uuid,
  p_sha256            text,
  p_extractor_version text
)
returns table (r2_key text, page_count int, bytes bigint, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not is_org_member(p_org_id) then
    raise exception 'not a member of org %', p_org_id using errcode = '42501';
  end if;

  if is_agent() and p_org_id <> agent_org() then
    raise exception 'caged agent cannot read artifacts for org %', p_org_id
      using errcode = '42501';
  end if;

  return query
  select a.r2_key, a.page_count, a.bytes, a.created_at
    from extraction_artifacts a
   where a.org_id = p_org_id
     and a.sha256 = p_sha256
     and a.extractor_version = btrim(p_extractor_version);
end $$;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
