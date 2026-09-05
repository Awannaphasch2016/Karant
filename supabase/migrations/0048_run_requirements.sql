-- ============================================================================
-- 0048 — TRACED REQUIREMENTS AND GENERATED ACCEPTANCE TESTS
--
-- `docs/spec/RUNNER.md` step 1. No runner, no execution, no new infrastructure —
-- the half that is valuable on its own and that has to be right before any
-- execution environment is worth building.
--
--   run_requirements   what the corpus OBLIGES, one row per requirement,
--                      each carrying the clauses and the validated citations
--                      it was traced to
--   run_tests          one acceptance test per requirement, result 'not_run'
--
-- ----------------------------------------------------------------------------
-- WHY NOT `test_cases` AND `traceability`, WHICH ALREADY EXIST
-- ----------------------------------------------------------------------------
--
-- Because they hold what the CORPUS says, and these hold what Karant WROTE.
--
-- `test_cases` is populated by `write_test_cases()` from a delivered test-report
-- spreadsheet — rows a vendor reported, extracted by `typed/test-cases.ts`.
-- `traceability` is the same shape for a delivered traceability matrix. A
-- reviewer reading either is reading evidence the client produced.
--
-- Putting a generated row in there makes an AI draft indistinguishable from a
-- vendor's own record, inside the table an acceptance review reads. That is
-- exactly the failure `docs/spec/FACTORY.md` §9 names — factory output becoming
-- corpus evidence — arriving through a different door.
--
-- Two further reasons, either of which would be sufficient on its own:
--
--   * `write_test_cases()` opens with `delete from test_cases where
--     document_id = ...`. Generating into it would DESTROY the rows extracted
--     from that document.
--   * `test_cases.document_id` is NOT NULL. A generated test belongs to a RUN,
--     not to a document — it is derived from many clauses across several files,
--     and naming one of them as its parent would be a lie the schema enforces.
--
-- The vocabulary is deliberately shared: `run_tests.result` uses the same five
-- values as `test_cases.result`, so the day a runner turns 'not_run' into
-- 'pass' the two tables can be read side by side.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. run_requirements — what the documents oblige
--
-- `citations` holds what `cite.ts` VALIDATED, never what a model claimed. A
-- citation that could not be resolved to a chunk actually retrieved is dropped
-- before it reaches this table, along with its requirement: an obligation whose
-- evidence cannot be produced is not an obligation, it is a guess.
--
-- `tor_clauses` mirrors `traceability.tor_clauses` in name and type on purpose.
-- The day someone joins generated requirements against a delivered matrix, the
-- column they need is spelled the same.
-- ----------------------------------------------------------------------------

create table run_requirements (
  id           bigint generated always as identity primary key,
  org_id       uuid not null references orgs(id) on delete cascade,
  run_id       uuid not null references runs(id) on delete cascade,

  -- REQ-001. Stable within a run, assigned by the writer, not by the model.
  ref          text not null,
  -- Karant's summary, in the interface language of the person who ran it.
  title        text not null check (length(title) between 1 and 400),
  -- VERBATIM, from the document. Never translated — a translated quote cannot
  -- be matched against the file on disk, and cite.ts would drop it anyway.
  quote        text not null,
  area         text,
  tor_clauses  text[] not null default '{}',
  -- [{documentId, filename, page, chunkId}] — resolvable, already validated.
  citations    jsonb not null default '[]'::jsonb,

  created_at   timestamptz not null default now(),

  constraint run_requirements_citations_small check (pg_column_size(citations) < 8192),
  foreign key (org_id, run_id) references runs (org_id, id) on delete cascade,
  unique (run_id, ref)
);

create index run_requirements_run_idx on run_requirements (run_id, id);


-- ----------------------------------------------------------------------------
-- 2. run_tests — one acceptance test per requirement
--
-- `result` DEFAULTS TO 'not_run' AND THAT IS THE HONEST STATE. Karant has no
-- execution environment; it writes a test and cannot run it. Every other value
-- in this column is a claim about something that happened elsewhere, and until
-- `docs/spec/RUNNER.md` is built nothing can put one there.
--
-- A test with no requirement is not permitted — `requirement_id` is NOT NULL.
-- The entire value of this table is the chain from a clause to a verdict, and a
-- test that entered it without a requirement would break the chain silently
-- while still counting in every total.
-- ----------------------------------------------------------------------------

create table run_tests (
  id             bigint generated always as identity primary key,
  org_id         uuid not null references orgs(id) on delete cascade,
  run_id         uuid not null references runs(id) on delete cascade,
  requirement_id bigint not null references run_requirements(id) on delete cascade,

  ref            text not null,                       -- TC-001
  title          text not null check (length(title) between 1 and 400),
  steps          text,
  expected       text,

  -- The SAME five values as test_cases.result in 0005. Shared vocabulary so a
  -- generated suite and a delivered one can be read together.
  result         text not null default 'not_run'
                 check (result in ('pass','fail','blocked','not_run','unknown')),
  -- Filled by a runner, and by nothing else. Null until then.
  ran_at         timestamptz,
  ran_by         text,                                -- runner label, not a person
  output_excerpt text check (output_excerpt is null or length(output_excerpt) <= 4000),

  created_at     timestamptz not null default now(),

  foreign key (org_id, run_id) references runs (org_id, id) on delete cascade,
  unique (run_id, ref)
);

create index run_tests_run_idx on run_tests (run_id, id);
create index run_tests_requirement_idx on run_tests (requirement_id);


-- ----------------------------------------------------------------------------
-- 3. RLS
--
-- No SECURITY DEFINER writer, deliberately. `write_test_cases()` needs one
-- because it is handed a document id and must re-assert what the policies would
-- have said; these tables are reached through a run, and `runs`' own visibility
-- predicate expresses that completely. A definer here would be a hole with
-- nothing behind it.
-- ----------------------------------------------------------------------------

alter table run_requirements enable row level security;
alter table run_requirements force  row level security;
alter table run_tests        enable row level security;
alter table run_tests        force  row level security;

create policy run_requirements_sel on run_requirements
  for select to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_requirements.run_id
      and r.project_id = any(visible_project_ids())
  ));

create policy run_requirements_ins on run_requirements
  for insert to authenticated
  with check (
    is_org_member(org_id)
    and karant_clearance(org_id) >= 20
    and exists (
      select 1 from runs r
      where r.id = run_requirements.run_id
        and r.org_id = run_requirements.org_id
        and r.project_id = any(visible_project_ids())
    )
  );

/*
  DELETE but no UPDATE. A requirement is regenerated wholesale when a run
  revisits gate 3 — delete-then-insert, the same discipline as
  `write_test_cases()` — and editing the quote on an existing row would let the
  evidence drift away from the clause it was traced to while the citation still
  claimed to prove it.
*/
create policy run_requirements_del on run_requirements
  for delete to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_requirements.run_id
      and r.project_id = any(visible_project_ids())
      and karant_clearance(r.org_id) >= 20
  ));

create policy run_tests_sel on run_tests
  for select to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_tests.run_id
      and r.project_id = any(visible_project_ids())
  ));

create policy run_tests_ins on run_tests
  for insert to authenticated
  with check (
    is_org_member(org_id)
    and karant_clearance(org_id) >= 20
    and exists (
      select 1 from runs r
      where r.id = run_tests.run_id
        and r.org_id = run_tests.org_id
        and r.project_id = any(visible_project_ids())
    )
  );

create policy run_tests_upd on run_tests
  for update to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_tests.run_id
      and r.project_id = any(visible_project_ids())
  ))
  with check (exists (
    select 1 from runs r
    where r.id = run_tests.run_id
      and r.project_id = any(visible_project_ids())
  ));

create policy run_tests_del on run_tests
  for delete to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_tests.run_id
      and r.project_id = any(visible_project_ids())
      and karant_clearance(r.org_id) >= 20
  ));

/*
  The run-scoped cage, matching `runs` and `workflow_artifacts`. An agent may
  read the requirements of the run it belongs to — that is its own working
  context — and may reach nothing else.
*/
create policy run_requirements_cage on run_requirements
  as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and run_id = agent_run()))
  with check (not is_agent() or (org_id = agent_org() and run_id = agent_run()));

create policy run_tests_cage on run_tests
  as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and run_id = agent_run()))
  with check (not is_agent() or (org_id = agent_org() and run_id = agent_run()));

grant select, insert, delete on run_requirements to authenticated;
grant select, insert, delete on run_tests to authenticated;

/*
  COLUMN-LEVEL UPDATE, and only the verdict columns.

  0041's lesson stated the other way round: a table-level UPDATE grant covers
  every column, which would leave the policy as the only thing between a caller
  and rewriting `expected` on a test that has already reported a verdict. A test
  whose expectation can be edited after it ran is not evidence of anything.

  Nothing writes these today. They exist so the runner has somewhere to put a
  result without a second migration reopening this table.
*/
grant update (result, ran_at, ran_by, output_excerpt) on run_tests to authenticated;

comment on table run_requirements is
  'What the corpus OBLIGES, traced to clauses, with citations cite.ts already '
  'validated. Karant-generated: never confuse with `traceability`, which holds '
  'a delivered matrix. docs/spec/RUNNER.md step 1.';

comment on table run_tests is
  'Acceptance tests Karant WROTE from run_requirements. `result` is ''not_run'' '
  'and stays there until something outside Vercel runs them — Karant has no '
  'execution environment. docs/spec/RUNNER.md.';
