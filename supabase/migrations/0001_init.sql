-- ============================================================================
-- Karant — 0001_init.sql
-- Postgres 17 (Supabase). Mode 1: ingest a finished client project, then ask
-- questions and run advisory agent tasks over it with real provenance.
--
-- DESIGN RULES ENCODED HERE (each one exists because getting it wrong is
-- expensive to undo after data lands):
--
--  1. org_id is denormalised onto EVERY row-bearing table. RLS predicates must
--     never traverse a foreign key to find the tenant — a correlated subquery
--     in a policy runs per candidate row and destroys the HNSW index.
--  2. Two principals: a human (Supabase Auth JWT) and an agent (short-TTL JWT
--     minted per run, carrying org/client/project/run claims). The agent is
--     caged by RESTRICTIVE policies so it is structurally incapable of reading
--     another client's rows, whatever the orchestrator asks it to do.
--  3. Every restriction is declared AS RESTRICTIVE. Permissive policies OR
--     together, so a single broad permissive policy silently defeats a
--     narrower one.
--  4. No `FOR ALL` policies. Split per command, or a leaked agent token can
--     UPDATE anything it can SELECT.
--  5. auth.uid() is always wrapped as (select auth.uid()) so the planner
--     hoists it to an InitPlan instead of re-evaluating per row.
--  6. NO blanket ALTER DEFAULT PRIVILEGES. RLS is not on by default in
--     Postgres, so granting all future public tables to `authenticated` means
--     one forgotten `enable row level security` in a later migration exposes a
--     table to every signed-in user in every org.
--  7. Append-only tables have UPDATE and DELETE revoked at the grant level,
--     not merely omitted from policies.
--  8. Content hashes and dedupe keys use COLLATE "C" so equality stays
--     byte-exact. ICU collations are non-deterministic; that is precisely the
--     wrong property for a uniqueness constraint.
-- ============================================================================

create extension if not exists vector;
create extension if not exists pg_trgm;
create extension if not exists pgcrypto;


-- ============================================================================
-- SECTION 1 — PRINCIPALS
-- ============================================================================

-- The agent's claims live under a namespaced `karant` object in the JWT so they
-- can never collide with a Supabase-reserved claim. A human token has no such
-- object, so is_agent() is false and every agent cage below is a no-op.
create or replace function karant_claims()
returns jsonb
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'karant',
    '{}'::jsonb
  );
$$;

create or replace function is_agent()
returns boolean
language sql stable
as $$
  select coalesce(karant_claims() ->> 'run_id', '') <> '';
$$;

create or replace function agent_org()      returns uuid language sql stable as
  $$ select nullif(karant_claims() ->> 'org_id',     '')::uuid $$;
create or replace function agent_client()   returns uuid language sql stable as
  $$ select nullif(karant_claims() ->> 'client_id',  '')::uuid $$;
create or replace function agent_project()  returns uuid language sql stable as
  $$ select nullif(karant_claims() ->> 'project_id', '')::uuid $$;
create or replace function agent_run()      returns uuid language sql stable as
  $$ select nullif(karant_claims() ->> 'run_id',     '')::uuid $$;

-- is_org_member() USED TO LIVE HERE, and could not: it reads org_members, and
-- Postgres validates a LANGUAGE sql body at CREATE time (check_function_bodies
-- is on by default), so a forward reference is a hard error. `supabase db push`
-- failed at statement 9 of this file on 2026-07-31, the first time it was ever
-- run against a real database.
--
-- Moved verbatim to Section 2, immediately after `create table org_members`.
-- Nothing about the function changed — same body, same SECURITY DEFINER, same
-- search_path, same revoke/grant. Only its position.


-- ============================================================================
-- SECTION 2 — TENANCY
-- ============================================================================

create table orgs (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  plan        text not null default 'trial'
              check (plan in ('trial','studio','agency','portfolio','enterprise')),
  -- Per-tenant inference caps. Enforced in application code; stored here so
  -- support can raise a limit without a deploy.
  monthly_usd_cap    numeric(10,2) not null default 50.00,
  settings    jsonb  not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create table org_members (
  org_id      uuid not null references orgs(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'member' check (role in ('owner','admin','member')),
  created_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on org_members (user_id);

-- SECURITY DEFINER because org_members is itself RLS-protected and this must
-- not recurse. Only ever reads auth.uid(), so a caller cannot probe another
-- user's memberships.
--
-- Position matters: this must come AFTER `create table org_members` above.
-- A LANGUAGE sql body is validated at CREATE time, so defining it in Section 1
-- with the other principal helpers — where it was until 2026-07-31 — fails the
-- whole migration.
create or replace function is_org_member(check_org uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from org_members
    where org_id = check_org
      and user_id = (select auth.uid())
  );
$$;

revoke all on function is_org_member(uuid) from public;
grant execute on function is_org_member(uuid) to authenticated;

create table clients (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs(id) on delete cascade,
  slug        text not null,
  name        text not null,
  created_at  timestamptz not null default now(),
  unique (org_id, slug),
  -- Composite unique so children can FK on (org_id, client_id) and the
  -- database itself guarantees a child cannot straddle two tenants.
  unique (org_id, id)
);
create index on clients (org_id);

-- ----------------------------------------------------------------------------
-- THE TABLE project-brain IS MISSING.
-- Its only unit is `clients`, but one client plainly has many engagements —
-- the folder labelled "GIT Conference" contains two distinct projects. Every
-- Mode 1 table below hangs off project_id, so this must exist first.
-- ----------------------------------------------------------------------------
create table projects (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references orgs(id) on delete cascade,
  client_id     uuid not null,
  slug          text not null,
  name          text not null,
  status        text not null default 'active'
                check (status in ('bidding','active','warranty','closed','archived')),
  repo_url      text,
  contract_value_thb  numeric(14,2),
  started_on    date,
  ended_on      date,
  -- Monotonic counter for ADR/decision display numbers (0042-slug).
  decision_counter int not null default 0,
  created_at    timestamptz not null default now(),
  unique (org_id, client_id, slug),
  unique (org_id, id),
  foreign key (org_id, client_id) references clients (org_id, id) on delete cascade
);
create index on projects (org_id, client_id);


-- ============================================================================
-- SECTION 3 — DOCUMENTS
-- ============================================================================

-- doc_type is a text column with a CHECK rather than an enum: the ISO/IEC 29110
-- work-product list will grow, and ALTER TYPE ADD VALUE cannot run inside a
-- transaction block, which breaks migration tooling.
--
-- The four types marked COMMERCIAL CRITICAL below drive the coverage gate: if
-- any of them is not 'embedded', the assistant refuses commercial questions
-- and names the missing file rather than answering from what did index.
create table documents (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references orgs(id) on delete cascade,
  project_id    uuid not null,

  source_type   text not null default 'file'
                check (source_type in ('file','manual','archive_entry')),

  -- NULL for manual entries: there is no object and nothing to dedupe against.
  sha256        text collate "C",
  storage_key   text collate "C",
  filename      text not null,
  mime          text,
  size_bytes    bigint,

  doc_type      text not null default 'unclassified' check (doc_type in (
                  -- commercial critical — these gate the answer path
                  'sow','contract','tor','cost_sheet',
                  -- ISO/IEC 29110 work products
                  'project_plan','risk_register','meeting_record','change_request',
                  'correction_register','backup_record','srs','ver_val',
                  'software_design','prototype','traceability','test_case',
                  'test_report','uat','uat_report','operation_guide','user_manual',
                  'delivery_doc','closure','sla','repository_record',
                  'software_configuration',
                  -- everything else
                  'source_code','email','note','image','unclassified','other'
                )),
  title         text,
  tags          text[] not null default '{}',

  status        text not null default 'pending' check (status in (
                  'pending','extracting','extracted','captioning',
                  'chunked','embedded','failed','skipped_duplicate'
                )),
  attempts      int  not null default 0,
  last_error    text,
  claimed_at    timestamptz,

  extractor            text,
  extractor_version    text not null default 'v0',
  extraction_confidence real,
  -- Thai-specific: set when the per-run consonant-to-combining-mark ratio says
  -- the embedded font CMap is broken. Such chunks stay retrievable but must
  -- never be quoted verbatim.
  thai_glyph_corrupt   boolean not null default false,

  page_count     int,
  image_count    int,
  has_text_layer boolean,
  has_docx_twin  uuid,
  is_fragment    boolean not null default false,
  fragment_note  text,

  parent_archive_id uuid references documents(id) on delete cascade,
  created_by     uuid references auth.users(id),
  created_at     timestamptz not null default now(),
  embedded_at    timestamptz,

  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade,
  unique (org_id, id),

  -- Content-addressed dedupe. Measured payoff on the GIT corpus: 56 files
  -- collapse to 51, including an 18,654,033-byte delivery package stored twice
  -- under two names in two lifecycle folders.
  constraint documents_sha_unique unique (org_id, sha256),
  constraint documents_file_needs_hash
    check (source_type = 'manual' or (sha256 is not null and storage_key is not null))
);

create index on documents (org_id, project_id, doc_type);
create index on documents (status, created_at) where status = 'pending';
-- The reaper's index: rows stuck mid-extraction past their timeout.
create index on documents (claimed_at) where status in ('extracting','captioning');

comment on column documents.thai_glyph_corrupt is
  'Per-document flag from the consonant/combining-mark ratio check. A single PDF '
  'can embed eight subset fonts of the same family with different broken CMaps, '
  'so this is a document-level hint; the authoritative flag is chunks.quality_flag.';


-- Raw extractor output, persisted to R2 BEFORE anything parses it.
-- Extraction is the largest single ingest cost -- measured $5.00 of a $9.32
-- per-project ingest (53.6%), falling to ~$0.68 once OCR is gated on text-layer
-- absence rather than on the absence of a DOCX twin. Vision captioning is the
-- other $4.30 and becomes the largest line after that, so it needs its own
-- cache keyed on (sha256, page_index, image_index). Both are irreversible
-- spends, and the chunking strategy will change a dozen times: a re-chunk must
-- never re-pay either of them.
create table extraction_artifacts (
  sha256            text collate "C" not null,
  extractor_version text not null,
  org_id            uuid not null references orgs(id) on delete cascade,
  r2_key            text collate "C" not null,
  page_count        int,
  bytes             bigint,
  created_at        timestamptz not null default now(),
  primary key (sha256, extractor_version)
);
create index on extraction_artifacts (org_id);


-- ============================================================================
-- SECTION 4 — CHUNKS
-- ============================================================================

create table chunks (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,          -- denormalised: RLS reads this directly
  project_id    uuid not null,          -- denormalised: scope filter without a join
  document_id   uuid not null references documents(id) on delete cascade,
  ordinal       int  not null,

  text          text not null,
  -- ICU-segmented, space-joined. Postgres has NO Thai text-search
  -- configuration: the default parser splits on whitespace, and Thai has none,
  -- so an entire Thai sentence becomes ONE lexeme and ts_rank silently returns
  -- 0. Written by the ingest worker via Intl.Segmenter('th').
  text_seg      text,
  lang          text not null default 'und',   -- per CHUNK, never per document

  -- Polymorphic citation anchor. The discriminator matters: a vision caption is
  -- an inference and must not render as a verified citation.
  anchor_kind   text not null check (anchor_kind in
                  ('pdf_text','pdf_ocr','ooxml_docx','ooxml_pptx','xlsx','image','plain','manual')),
  anchor        jsonb not null default '{}'::jsonb,
  page_index    int,                    -- lifted out of anchor for indexing
  citable       boolean not null default true,
  quality_flag  text check (quality_flag in ('clean','glyph_corrupt','low_ocr_confidence')),

  token_count   int,
  char_length   int,
  content_hash  text collate "C",

  embedding     vector(1024),           -- BGE-M3. Under pgvector's 2000-dim
                                        -- HNSW ceiling for `vector`, so no
                                        -- halfvec needed until measured.
  embedding_model text not null default 'bge-m3',

  fts tsvector generated always as (
    to_tsvector('simple', coalesce(text_seg, text))
  ) stored,

  created_at    timestamptz not null default now(),

  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade,
  unique (document_id, ordinal)
);

-- Hot-path filter. Every retrieval query is scoped by org and project first.
create index on chunks (org_id, project_id) where embedding is not null;
create index chunks_fts_idx on chunks using gin (fts);
create index on chunks (document_id, ordinal);

-- ----------------------------------------------------------------------------
-- BUILD THE HNSW INDEX AFTER THE FIRST BULK LOAD, NOT BEFORE.
-- Inserting into a live HNSW graph is far slower than building it once, and an
-- index built on an empty table is actively useless. Run this statement after
-- the first project finishes ingesting:
--
--   create index concurrently chunks_embedding_idx on chunks
--     using hnsw (embedding vector_cosine_ops) with (m = 16, ef_construction = 64);
--
-- And on every FILTERED vector query (which is all of them, since scope is
-- always applied), set this or you get 3 results where the user expects 30:
--   set local hnsw.iterative_scan = relaxed_order;
-- ----------------------------------------------------------------------------

-- 'simple', never 'english': English stemming mangles the Latin technical terms
-- (ThaID, MQTT, mod_cms_advance_training) that are the highest-signal strings
-- in a Thai document.
comment on column chunks.fts is
  'Built from text_seg when present. CI must assert that a known Thai phrase '
  'produces more than one lexeme, or lexical retrieval is silently dead.';


-- ============================================================================
-- SECTION 5 — COVERAGE  (what the corpus does NOT have)
-- ============================================================================

-- security_invoker so the view is subject to the caller's RLS on documents.
-- Without it the view runs as owner and leaks across tenants.
create view project_coverage
with (security_invoker = true) as
select
  d.org_id,
  d.project_id,
  d.doc_type,
  d.doc_type in ('sow','contract','tor','cost_sheet') as commercial_critical,
  count(*)                                               as total,
  count(*) filter (where d.status = 'embedded')          as embedded,
  count(*) filter (where d.status = 'failed')            as failed,
  count(*) filter (where d.is_fragment)                  as fragments,
  array_agg(d.filename order by d.filename)
    filter (where d.status <> 'embedded')                as not_ready
from documents d
where d.status <> 'skipped_duplicate'
group by d.org_id, d.project_id, d.doc_type;

comment on view project_coverage is
  'The answer path reads this BEFORE retrieval, never after. If any row with '
  'commercial_critical = true has embedded < total, commercial questions are '
  'refused and not_ready is named back to the user. Reporting absence-of-clause '
  'as absence-of-obligation is the worst output this product can produce.';


-- ============================================================================
-- SECTION 6 — AGENT RUNS
-- ============================================================================

create table runs (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references orgs(id) on delete cascade,
  client_id     uuid not null,
  project_id    uuid not null,

  mode          text not null default 'run' check (mode in ('ask','run')),
  workflow_row  text check (workflow_row in
                  ('code_review','documentation','requirement_discovery',
                   'bug_fixing','feature_development','incident_response')),
  prompt        text not null,

  status        text not null default 'queued' check (status in
                  ('queued','running','blocked_ask','done','failed','abandoned')),
  pending_ask_id uuid,

  -- LABEL ONLY. Drives the 11-dot function ribbon in the UI. It authorises
  -- nothing: it is derived from what a segment produced, and anything the model
  -- writes about itself cannot gate a safety decision.
  current_function smallint check (current_function between 1 and 11),

  -- Loop detector. The model may CLOSE an item but may not edit or remove one.
  open_items    jsonb not null default '[]'::jsonb,
  no_progress_iterations int not null default 0,

  -- ------------------------------------------------------------------------
  -- COUNTERS ARE READ AND WRITTEN FROM THIS TABLE INSIDE EVERY STEP.
  -- Never hold them in worker closure state across a suspend: the fuse that
  -- guarantees a human eventually sees the run would reset to zero on resume,
  -- silently, in the worst possible direction.
  -- ------------------------------------------------------------------------
  tokens_in     bigint  not null default 0,
  tokens_out    bigint  not null default 0,
  spend_usd     numeric(10,4) not null default 0,
  budget_usd    numeric(10,4) not null default 5.0000,
  segment_no    int not null default 1,

  assignee_id   uuid references auth.users(id),
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  last_event_at timestamptz not null default now(),
  ended_at      timestamptz,

  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade,
  unique (org_id, id)
);

create index on runs (org_id, status, last_event_at desc);
create index on runs (org_id) where status = 'blocked_ask';
create index on runs (project_id, created_at desc);


-- Append-only. Both the Realtime source and the audit log.
create table run_events (
  id          bigint generated always as identity primary key,
  org_id      uuid not null references orgs(id) on delete cascade,
  client_id   uuid not null,
  run_id      uuid not null references runs(id) on delete cascade,
  ts          timestamptz not null default now(),
  type        text not null check (type in (
                'run.created','segment.started','segment.done','ask.raised',
                'ask.answered','artifact.written','precedent.looked_up',
                'budget.warning','run.ended','run.failed'
              )),
  function_id smallint,
  payload     jsonb not null default '{}'::jsonb,
  -- Supabase Realtime caps a database-change payload at 1024 KB on EVERY plan.
  -- Markdown bodies travel by reference, never inline.
  constraint run_events_payload_small check (pg_column_size(payload) < 8192)
);
create index on run_events (run_id, id desc);
create index on run_events (org_id, ts desc);


-- ============================================================================
-- SECTION 7 — ASKS  (the human-in-the-loop boundary)
-- ============================================================================

create table asks (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references orgs(id) on delete cascade,
  client_id     uuid not null,
  project_id    uuid not null,
  run_id        uuid not null references runs(id) on delete cascade,

  -- WHY the run stopped. Every one of these is computed by orchestrator code
  -- from an observable property of the run or the proposed action. None is a
  -- field the model wrote about itself — an agent that is confidently wrong
  -- would otherwise sail through the very gate built to catch it.
  reason        text not null check (reason in
                  ('missing_document','ambiguous_scope','document_conflict',
                   'budget','loop','agent_requested','risk')),
  risk_keys     text[] not null default '{}',
  -- The closed 17-value vocabulary from the workflow/decision-point table.
  -- A LABEL for the UI, the audit trail and the precedent key. Never a trigger.
  decision_point text,

  headline      text not null,
  body_r2_key   text collate "C",       -- rendered ask markdown; never inline
  options       jsonb not null default '[]'::jsonb,
  recommended_option_id text,

  -- Pre-filled prior answer. DISPLAY ONLY — it never resolves the ask.
  precedent     jsonb,
  -- Lookup input plus the full result set. Answers both "why did it suggest
  -- that?" and the harder "why did it NOT stop?" without a six-column audit table.
  lookup_audit  jsonb,

  state         text not null default 'open' check (state in ('open','answered','expired')),
  deadline      timestamptz not null default (now() + interval '72 hours'),
  answered_by   uuid references auth.users(id),
  answered_at   timestamptz,
  answer        jsonb,

  created_at    timestamptz not null default now(),

  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade,
  unique (org_id, id)
);

-- The cron reaper's index.
create index on asks (deadline) where state = 'open';
create index on asks (org_id, state, created_at desc);
create index on asks (run_id);

alter table runs add constraint runs_pending_ask_fk
  foreign key (pending_ask_id) references asks(id) on delete set null;

comment on table asks is
  'Auto-resolve is OFF in v1, tenant-wide, no flag. Every ask reaches a human. '
  'The only signals that could authorise silent auto-apply are the classifier '
  'risk flags, and those are exactly the flags that mean a human must look. '
  'On expiry the run is abandoned — never auto-defaulted: a machine-applied '
  'decision recorded with a named engineer is a discoverable liability artifact.';


-- ============================================================================
-- SECTION 8 — DECISIONS  (the precedent corpus)
-- ============================================================================

create table decisions (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references orgs(id) on delete cascade,
  client_id     uuid not null,
  project_id    uuid not null,
  run_id        uuid references runs(id) on delete set null,
  ask_id        uuid references asks(id) on delete set null,

  display_no    int not null,                    -- the NNNN in 0042-slug.md
  slug          text not null,
  decision_point text,
  -- Canonical sorted classifier flags, e.g. 'prod_write|touches_auth'.
  -- ORCHESTRATOR-COMPUTED. Never supplied by the model, because the model would
  -- then be supplying the value that authorises its own precedent match.
  risk_key      text not null default '',

  question      text not null,
  options       jsonb not null default '[]'::jsonb,
  outcome       text,
  rationale     text,

  status        text not null default 'proposed'
                check (status in ('proposed','accepted','rejected','superseded')),
  superseded_by uuid references decisions(id),
  -- Temporal validity. Answers must be able to say "this was the decision as of
  -- March 2024, superseded in the Beta engagement" rather than stating a stale
  -- ADR as current fact.
  valid_from    date,
  valid_until   date,

  resolved_by_user_id uuid references auth.users(id),
  resolved_at   timestamptz,
  artifact_r2_key text collate "C",               -- the MADR 4.0 markdown
  created_at    timestamptz not null default now(),

  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade,
  unique (org_id, project_id, display_no)
);

-- ----------------------------------------------------------------------------
-- THE PRECEDENT INDEX. This single index is the entire "have I decided this
-- before?" engine. Note client_id is in the key and is NOT a setting: a
-- precedent lookup never crosses a client boundary. Prose generated with two
-- clients' data in context cannot be redacted after the fact.
-- ----------------------------------------------------------------------------
create index decisions_precedent_idx on decisions
  (org_id, client_id, project_id, decision_point, risk_key, resolved_at desc)
  where status = 'accepted' and superseded_by is null;

-- Free-text search over past questions. Trigram, not embeddings: with a corpus
-- in the hundreds and auto-resolve off, this is faster, free, explainable, and
-- has no model-drift failure mode.
create index decisions_question_trgm on decisions using gin (question gin_trgm_ops);


-- ============================================================================
-- SECTION 9 — USAGE LEDGER
-- ============================================================================

-- Build this in v1 even though billing is deferred. Metering is a painful
-- retrofit, and without the idempotency key a retry double-bills.
create table usage_ledger (
  id              bigint generated always as identity primary key,
  org_id          uuid not null references orgs(id) on delete cascade,
  project_id      uuid,
  run_id          uuid,
  document_id     uuid,
  kind            text not null check (kind in
                    ('ocr_page','vision_image','embedding','generation','rerank')),
  vendor          text not null,
  model           text,
  units           numeric(14,4) not null,
  usd             numeric(10,6) not null,
  -- '{job_id}:{step_name}' derived from persisted state — never a timestamp,
  -- never a random value.
  idempotency_key text collate "C" not null,
  created_at      timestamptz not null default now(),
  unique (idempotency_key)
);
create index on usage_ledger (org_id, created_at desc);
create index on usage_ledger (run_id) where run_id is not null;


-- ============================================================================
-- SECTION 10 — ROW LEVEL SECURITY
-- ============================================================================

alter table orgs                  enable row level security;
alter table org_members           enable row level security;
alter table clients               enable row level security;
alter table projects              enable row level security;
alter table documents             enable row level security;
alter table extraction_artifacts  enable row level security;
alter table chunks                enable row level security;
alter table runs                  enable row level security;
alter table run_events            enable row level security;
alter table asks                  enable row level security;
alter table decisions             enable row level security;
alter table usage_ledger          enable row level security;

-- FORCE so the table owner is subject to policies too. Without this, any
-- connection that happens to authenticate as the owner bypasses everything.
alter table clients               force row level security;
alter table projects              force row level security;
alter table documents             force row level security;
alter table extraction_artifacts  force row level security;
alter table chunks                force row level security;
alter table runs                  force row level security;
alter table run_events            force row level security;
alter table asks                  force row level security;
alter table decisions             force row level security;
alter table usage_ledger          force row level security;

-- ----------------------------------------------------------------------------
-- 10a. THE AGENT CAGE — restrictive, applies to every tenant table.
--
-- For a human token is_agent() is false and the predicate short-circuits true,
-- so this costs nothing. For an agent token it is an absolute boundary: the
-- agent executing Northwind's work is structurally incapable of reading
-- Cascade Freight's rows. No prompt injection in a pasted transcript or an
-- imported ADR can exfiltrate another client's corpus, because the database
-- refuses before the model is ever consulted.
-- ----------------------------------------------------------------------------
create policy agent_cage on projects   as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and id = agent_project()))
  with check (not is_agent() or (org_id = agent_org() and id = agent_project()));

create policy agent_cage on documents  as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and project_id = agent_project()))
  with check (not is_agent() or (org_id = agent_org() and project_id = agent_project()));

create policy agent_cage on chunks     as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and project_id = agent_project()))
  with check (not is_agent() or (org_id = agent_org() and project_id = agent_project()));

create policy agent_cage on decisions  as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and project_id = agent_project()))
  with check (not is_agent() or (org_id = agent_org() and project_id = agent_project()));

-- An agent may only ever touch ITS OWN run and its own asks.
create policy agent_cage on runs       as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and id = agent_run()))
  with check (not is_agent() or (org_id = agent_org() and id = agent_run()));

create policy agent_cage on run_events as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and run_id = agent_run()))
  with check (not is_agent() or (org_id = agent_org() and run_id = agent_run()));

create policy agent_cage on asks       as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and run_id = agent_run()))
  with check (not is_agent() or (org_id = agent_org() and run_id = agent_run()));

-- An agent never reads the ledger and never reads other clients' extractions.
create policy agent_cage on usage_ledger as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent() or org_id = agent_org());
create policy agent_cage on extraction_artifacts as restrictive for all to authenticated
  using (not is_agent() or org_id = agent_org())
  with check (not is_agent() or org_id = agent_org());

-- ----------------------------------------------------------------------------
-- 10b. HUMAN ACCESS — permissive, split per command. Never FOR ALL.
-- ----------------------------------------------------------------------------
create policy org_read on orgs for select to authenticated
  using (is_org_member(id));
create policy member_read on org_members for select to authenticated
  using (user_id = (select auth.uid()) or is_org_member(org_id));

create policy sel on clients for select to authenticated using (is_org_member(org_id));
create policy ins on clients for insert to authenticated with check (is_org_member(org_id));
create policy upd on clients for update to authenticated
  using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy del on clients for delete to authenticated using (is_org_member(org_id));

create policy sel on projects for select to authenticated using (is_org_member(org_id));
create policy ins on projects for insert to authenticated with check (is_org_member(org_id));
create policy upd on projects for update to authenticated
  using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy del on projects for delete to authenticated using (is_org_member(org_id));

create policy sel on documents for select to authenticated using (is_org_member(org_id));
create policy ins on documents for insert to authenticated with check (is_org_member(org_id));
create policy upd on documents for update to authenticated
  using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy del on documents for delete to authenticated using (is_org_member(org_id));

create policy sel on extraction_artifacts for select to authenticated using (is_org_member(org_id));

-- Chunks are derived data: the ingest worker writes them, humans only read.
create policy sel on chunks for select to authenticated using (is_org_member(org_id));

create policy sel on runs for select to authenticated using (is_org_member(org_id));
create policy ins on runs for insert to authenticated with check (is_org_member(org_id));
create policy upd on runs for update to authenticated
  using (is_org_member(org_id)) with check (is_org_member(org_id));

create policy sel on run_events for select to authenticated using (is_org_member(org_id));

create policy sel on asks for select to authenticated using (is_org_member(org_id));
-- Answering an ask is the ONLY write a human makes here, and only while open.
create policy answer on asks for update to authenticated
  using (is_org_member(org_id) and state = 'open')
  with check (is_org_member(org_id));

create policy sel on decisions for select to authenticated using (is_org_member(org_id));
create policy ins on decisions for insert to authenticated with check (is_org_member(org_id));
create policy upd on decisions for update to authenticated
  using (is_org_member(org_id)) with check (is_org_member(org_id));

create policy sel on usage_ledger for select to authenticated using (is_org_member(org_id));


-- ============================================================================
-- SECTION 11 — GRANTS  (explicit, per table. No ALTER DEFAULT PRIVILEGES.)
-- ============================================================================

grant usage on schema public to authenticated, service_role;

grant select                          on orgs, org_members to authenticated;
grant select, insert, update, delete  on clients, projects, documents to authenticated;
grant select                          on extraction_artifacts, chunks, run_events, usage_ledger to authenticated;
grant select, insert, update          on runs, decisions to authenticated;
grant select, update                  on asks to authenticated;
grant select                          on project_coverage to authenticated;

-- Append-only in the strongest sense: revoked at the grant level, so a missing
-- policy cannot accidentally permit it.
revoke update, delete on run_events   from authenticated;
revoke update, delete on usage_ledger from authenticated;
revoke insert         on asks         from authenticated;   -- only the worker raises asks

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- anon gets nothing. Every query requires a session.


-- ============================================================================
-- SECTION 12 — ORG BOOTSTRAP
-- ============================================================================

create or replace function bootstrap_org(org_name text, org_slug text)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare new_org uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated';
  end if;
  -- An agent token must never be able to create an org.
  if is_agent() then
    raise exception 'agent principal cannot bootstrap an org';
  end if;

  select org_id into new_org from org_members
    where user_id = (select auth.uid()) order by created_at limit 1;
  if new_org is not null then
    return new_org;
  end if;

  insert into orgs (name, slug) values (org_name, org_slug) returning id into new_org;
  insert into org_members (org_id, user_id, role) values (new_org, (select auth.uid()), 'owner');
  return new_org;
end;
$$;

revoke all on function bootstrap_org(text, text) from public;
grant execute on function bootstrap_org(text, text) to authenticated;


-- ============================================================================
-- SECTION 13 — INVARIANTS THE CI SUITE MUST ASSERT
--
-- These are not optional. They are also the artifact you show a client's
-- procurement officer when they ask how tenant isolation is enforced.
--
--   1. Every table in `public` has relrowsecurity = true.
--        select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
--        where n.nspname='public' and c.relkind='r' and not c.relrowsecurity;
--        -- must return zero rows
--
--   2. A JWT for org A returns zero rows from every table for org B.
--   3. An agent JWT scoped to project P cannot SELECT a chunk from project Q
--      in the SAME org.
--   4. An agent JWT cannot INSERT into usage_ledger or UPDATE another run.
--   5. to_tsvector('simple', text_seg) on a known Thai phrase yields > 1 lexeme.
--        select array_length(tsvector_to_array(to_tsvector('simple',
--          'ผู้รับจ้าง ต้อง ออกแบบ และ เสนอ ให้ กรม เห็นชอบ')), 1) > 1;
--   6. Array.from(text).length in the worker equals char_length(text) here.
--      JS counts UTF-16 units; Postgres counts codepoints. Thai is entirely BMP
--      so they agree — until one emoji or CJK Extension B character appears and
--      every citation offset after it drifts by one.
--   7. show_trgm('ค่าใช้จ่าย') retains the Thai combining marks. pg_trgm ignores
--      non-alphanumerics, and every Thai tone mark is Unicode category Mn. If
--      they are stripped, distinct Thai words collapse to the same trigram set
--      and this index is actively misleading rather than merely weak.
-- ============================================================================
