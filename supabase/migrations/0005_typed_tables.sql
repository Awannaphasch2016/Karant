-- ============================================================================
-- Karant — 0005_typed_tables.sql
-- The eight typed tables that pipeline step 15 extracts into.
--
-- WHY THESE EXIST AT ALL:
--   "How many test cases failed?" over 159 rows, answered by top-k retrieval,
--   returns 8 chunks and a confidently wrong number. That is the worst output a
--   product sold on provenance can produce. Counting and aggregate questions go
--   to SQL; only semantic questions go to the vector index.
--
-- THE RULE THAT MAKES THEM CITABLE:
--   Every row carries document_id + anchor. A SQL answer is still a cited
--   answer — "8 of 159 failed [S1]" must resolve to the same highlighted region
--   as a retrieved chunk would. A typed row with no anchor is a number with no
--   provenance, which is exactly what this product exists not to produce.
--
-- TENANCY: identical to every other table — denormalised org_id and project_id,
-- a sensitivity integer, RLS through visible_project_ids(), and the agent cage
-- as a RESTRICTIVE policy. Nothing here invents a new pattern.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- Shared shape. Each table repeats these columns rather than inheriting, because
-- Postgres table inheritance does not carry constraints or RLS to children.
--
--   org_id, project_id   denormalised — RLS never traverses a foreign key
--   document_id          provenance: which file this row was read out of
--   anchor               jsonb, same discriminated shape as chunks.anchor, so a
--                        SQL answer cites exactly like a retrieved chunk
--   sensitivity          inherited from the parent document by trigger
--   source_confidence    extraction confidence, so a low-confidence OCR row can
--                        be excluded from a count rather than silently included
-- ----------------------------------------------------------------------------

-- Issues found and fixed during delivery. On the GIT corpus: 60 rows,
-- Dev 32 / HTML 25, Website 31 / Backoffice 23 / Mobile 3, Low 36 / Med 17 / High 4.
create table corrections (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,
  project_id    uuid not null,
  document_id   uuid not null references documents(id) on delete cascade,
  anchor        jsonb not null default '{}'::jsonb,
  sensitivity   smallint not null default 0,
  source_confidence real,

  ref           text,                    -- vendor's own row id, if any
  raised_on     date,
  closed_on     date,
  module        text,                    -- Website / Backoffice / Mobile
  discipline    text,                    -- Dev / HTML / ...
  severity      text,                    -- Low / Medium / High / Critical
  summary       text not null,
  fix_method    text,
  raised_by     text,
  -- The most valuable column in the whole migration: the GIT project's formal
  -- 30-item risk register predicted none of its three real blockers, and two of
  -- those were caused by the client. That fact is only recoverable if this is
  -- recorded at extraction time.
  caused_by     text check (caused_by in ('vendor','client','third_party','unknown')),
  created_at    timestamptz not null default now(),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);

create table defects (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,
  project_id    uuid not null,
  document_id   uuid not null references documents(id) on delete cascade,
  anchor        jsonb not null default '{}'::jsonb,
  sensitivity   smallint not null default 0,
  source_confidence real,

  ref           text,
  module        text,
  surface       text,
  priority      text,
  status        text,
  summary       text not null,
  assignee_kind text,
  created_at    timestamptz not null default now(),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);

-- 159 rows on the GIT corpus but only 137 unique ids — one block is duplicated
-- verbatim. Store what the sheet says; dedupe at query time on (project_id, ref)
-- and report the discrepancy rather than silently collapsing it.
create table test_cases (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,
  project_id    uuid not null,
  document_id   uuid not null references documents(id) on delete cascade,
  anchor        jsonb not null default '{}'::jsonb,
  sensitivity   smallint not null default 0,
  source_confidence real,

  ref           text,                    -- TC-001 etc
  family        text,
  title         text not null,
  precondition  text,
  steps         text,
  expected      text,
  actual        text,
  result        text check (result in ('pass','fail','blocked','not_run','unknown')),
  run_kind      text check (run_kind in ('staging','uat','regression','unknown')),
  run_on        date,
  created_at    timestamptz not null default now(),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);

create table risks (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,
  project_id    uuid not null,
  document_id   uuid not null references documents(id) on delete cascade,
  anchor        jsonb not null default '{}'::jsonb,
  sensitivity   smallint not null default 0,
  source_confidence real,

  ref           text,
  category      text,
  description   text not null,
  likelihood    text,
  impact        text,
  mitigation    text,
  owner         text,
  -- Set true when a logged risk can be matched to a correction that actually
  -- happened. The register-versus-reality diff is a headline Phase 1 answer and
  -- it needs somewhere to record the join.
  materialised  boolean not null default false,
  created_at    timestamptz not null default now(),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);

-- One logical record spans a merged block (B12:M24 on the real sheet), so the
-- anchor is a resolved range, never a single cell.
create table traceability (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,
  project_id    uuid not null,
  document_id   uuid not null references documents(id) on delete cascade,
  anchor        jsonb not null default '{}'::jsonb,
  sensitivity   smallint not null default 0,
  source_confidence real,

  ref           text,
  requirement   text not null,
  tor_clauses   text[] not null default '{}',
  design_ref    text,
  test_ref      text,
  result        text,
  module        text,
  created_at    timestamptz not null default now(),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);

-- sensitivity defaults to 30 (manager+): a cost line is the margin on someone's
-- own salary. The trigger below would derive it from the parent document anyway,
-- but a cost line pasted into a non-cost_sheet file must not fall through to 0.
create table cost_lines (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,
  project_id    uuid not null,
  document_id   uuid not null references documents(id) on delete cascade,
  anchor        jsonb not null default '{}'::jsonb,
  sensitivity   smallint not null default 30,
  source_confidence real,

  category      text,                    -- personnel / training / documentation
  role          text,
  headcount     numeric(8,2),
  rate_thb      numeric(14,2),
  months        numeric(6,2),
  amount_thb    numeric(14,2),
  note          text,
  -- The real cost sheet contradicts itself: the multiplier column says
  -- "1 person x 50,000" against a 201,750 total. Surface the disagreement, never
  -- smooth it over — a rate card derived from a self-contradictory sheet is worse
  -- than no rate card.
  inconsistent  boolean not null default false,
  created_at    timestamptz not null default now(),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);

create table payment_milestones (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,
  project_id    uuid not null,
  document_id   uuid not null references documents(id) on delete cascade,
  anchor        jsonb not null default '{}'::jsonb,
  sensitivity   smallint not null default 30,
  source_confidence real,

  ordinal       int,                     -- งวดที่ 1, 2, ...
  label         text,
  percent       numeric(5,2),
  amount_thb    numeric(14,2),
  -- The GIT contract released both instalments on acceptance by the inspection
  -- committee, not on a date. That is the commercial term that matters most and
  -- it is a candidate house standard, so it gets its own column.
  trigger_kind  text check (trigger_kind in ('acceptance','date','delivery','other','unknown')),
  due_on        date,
  accepted_on   date,
  created_at    timestamptz not null default now(),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);

-- The recurring, dated, revenue-generating obligation nobody built for: the real
-- SLA mandates four inspection reports a year on fixed dates, plus a renewal
-- solicitation one month before expiry.
create table sla_terms (
  id            bigint generated always as identity primary key,
  org_id        uuid not null,
  project_id    uuid not null,
  document_id   uuid not null references documents(id) on delete cascade,
  anchor        jsonb not null default '{}'::jsonb,
  sensitivity   smallint not null default 20,
  source_confidence real,

  warranty_from date,
  warranty_to   date,
  fix_within_days int,
  inspection_dates date[] not null default '{}',
  renewal_solicit_on date,
  void_conditions text,
  onsite_chargeable boolean,
  exclusions    text,
  created_at    timestamptz not null default now(),
  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade
);


-- ----------------------------------------------------------------------------
-- Indexes. Every query is scoped by project first, then filtered or counted.
-- ----------------------------------------------------------------------------
create index on corrections         (org_id, project_id, severity);
create index on corrections         (org_id, project_id, caused_by);
create index on defects             (org_id, project_id, module, priority);
create index on test_cases          (org_id, project_id, result);
create index on test_cases          (org_id, project_id, ref);
create index on risks               (org_id, project_id, materialised);
create index on traceability        (org_id, project_id);
create index on cost_lines          (org_id, project_id, category);
create index on payment_milestones  (org_id, project_id, ordinal);
create index on sla_terms           (org_id, project_id, warranty_to);

create index on corrections         (document_id);
create index on defects             (document_id);
create index on test_cases          (document_id);
create index on risks               (document_id);
create index on traceability        (document_id);
create index on cost_lines          (document_id);
create index on payment_milestones  (document_id);
create index on sla_terms           (document_id);


-- ----------------------------------------------------------------------------
-- Sensitivity inheritance, identical to chunks. A typed row extracted from a
-- cost sheet must be as protected as the chunk beside it, or the junior who
-- cannot read the document reads the numbers out of the table instead.
-- ----------------------------------------------------------------------------
create or replace function typed_row_inherit_sensitivity()
returns trigger language plpgsql
security definer set search_path = public, pg_temp as $$
declare parent smallint;
begin
  select d.sensitivity into parent from documents d where d.id = new.document_id;
  -- Take the HIGHER of the row default and the parent. A cost line found inside
  -- an otherwise unclassified file stays manager-only.
  new.sensitivity := greatest(coalesce(parent, 0), coalesce(new.sensitivity, 0));
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['corrections','defects','test_cases','risks',
                           'traceability','cost_lines','payment_milestones','sla_terms']
  loop
    execute format(
      'create trigger %I_sensitivity before insert on %I
       for each row execute function typed_row_inherit_sensitivity()', t, t);
  end loop;
end $$;

-- Reclassifying a document must re-stamp its typed rows too, exactly as it
-- re-stamps its chunks.
create or replace function documents_cascade_sensitivity_typed()
returns trigger language plpgsql
security definer set search_path = public, pg_temp as $$
declare t text;
begin
  if new.sensitivity is distinct from old.sensitivity then
    foreach t in array array['corrections','defects','test_cases','risks',
                             'traceability','cost_lines','payment_milestones','sla_terms']
    loop
      execute format('update %I set sensitivity = greatest($1, sensitivity)
                      where document_id = $2', t) using new.sensitivity, new.id;
    end loop;
  end if;
  return new;
end;
$$;

create trigger documents_sensitivity_cascade_typed
  after update of sensitivity on documents
  for each row execute function documents_cascade_sensitivity_typed();


-- ----------------------------------------------------------------------------
-- RLS. Same two axes as chunks: assignment (visible_project_ids) and clearance
-- (sensitivity), plus the agent cage. Written in a loop because eight identical
-- policy sets hand-copied is eight chances to omit one.
-- ----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['corrections','defects','test_cases','risks',
                           'traceability','cost_lines','payment_milestones','sla_terms']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);

    execute format(
      'create policy agent_cage on %I as restrictive for all to authenticated
         using (not is_agent() or (org_id = agent_org() and project_id = agent_project()))
         with check (not is_agent() or (org_id = agent_org() and project_id = agent_project()))', t);

    execute format(
      'create policy sel on %I for select to authenticated
         using (project_id = any(visible_project_ids())
                and sensitivity <= karant_clearance(org_id))', t);

    -- Derived data: the ingest worker writes it, humans only read it.
    execute format('grant select on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;

grant usage, select on all sequences in schema public to service_role;


-- ============================================================================
-- WHAT THIS UNLOCKS — the three Phase 1 answers that are COMPUTED, not retrieved
--
-- 1. Risks predicted versus risks that happened:
--      select r.description, r.likelihood, r.impact
--      from risks r
--      where r.project_id = $1 and not r.materialised;
--      select c.summary, c.caused_by, c.raised_on
--      from corrections c
--      where c.project_id = $1 and c.caused_by = 'client';
--
-- 2. Defects by module and surface:
--      select module, surface, priority, count(*)
--      from defects where project_id = $1
--      group by 1,2,3 order by 4 desc;
--
-- 3. The count that top-k gets wrong:
--      select result, count(*), count(distinct ref) as unique_refs
--      from test_cases where project_id = $1 group by 1;
--      -- 159 rows, 137 unique refs on the GIT corpus. Report BOTH numbers;
--      -- collapsing them silently is how a wrong count looks correct.
--
-- Every one of these must render its citations from the `anchor` column. A
-- number without a resolvable source is not an answer this product may give.
-- ============================================================================
