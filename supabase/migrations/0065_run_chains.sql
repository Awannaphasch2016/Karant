-- =============================================================================
-- 0065 — run_chains: ONE REQUEST, SEVERAL PRODUCTION LINES, IN ORDER
-- =============================================================================
--
-- prompt/CHAINS.md §7. This is the row a chain IS.
--
-- 0062 wrote `runs.chain_id` as a marker with no foreign key, and said why:
-- "run_chains is Phase 3's table. Until it exists this is a marker and not a
-- reference, and the FK belongs in the migration that creates what it would
-- point at." That migration is this one, and §6 keeps the promise.
--
-- -----------------------------------------------------------------------------
-- THERE IS NO CREDENTIAL COLUMN, AND THAT IS THE WHOLE FINDING OF PHASE 3
-- -----------------------------------------------------------------------------
--
-- A draft of this table carried a driver session — something a background worker
-- could hold in order to walk stations while nobody was watching. It is absent
-- because the driver is absent.
--
-- `modelStations()` was re-derived across all ten lines: EVERY LINE'S FINAL
-- SEGMENT IS EMPTY. The last decision sits at `confirm` (station 10), or
-- `decide` (6) for requirement_discovery, and no model station follows it. So a
-- line boundary is always crossed by a person's request, on all ten lines — a
-- chain never needs a machine to finish a line.
--
-- And one `runStation` call is ONE Execute pass: `segment_no` is read off the
-- row and written back, persisted rather than held in a closure. The unit that
-- must fit inside a request is a single model call.
--
-- So nothing here outlives a session, and this table needs no secret. Which is
-- as well, because `src/lib/agent/session.ts` records that a background
-- principal is not available on this project at all: ES256 is in use, Supabase
-- holds the private half, and the symmetric HS256 key that would work is refused
-- because anyone holding it can mint `service_role`.
--
-- -----------------------------------------------------------------------------
-- A CHAIN OF ONE IS TODAY'S PRODUCT
-- -----------------------------------------------------------------------------
--
-- CHAINS.md §7 states it as an invariant: a plan of length 1 must behave exactly
-- like a V2 run started from /factory-v2 now — same stations, same gates, same
-- cost. That is what lets `run_chains` be the only path, with no `run` versus
-- `chain` branch anywhere. It is easy to lose the first time somebody adds a
-- "quick run" shortcut that skips the chain row.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1 — the line vocabulary, as something a CHECK can use
-- -----------------------------------------------------------------------------
--
-- `runs.workflow_row` carries its ten values in a CHECK (0001, widened by 0055).
-- A CHECK cannot subquery, so an array constraint on the plan needs the same
-- list reachable from an IMMUTABLE function.
--
-- Two copies of one list is exactly the drift 0060 exists to prevent, so
-- `npm run guards` compares this against `v2-model.ts` and against 0055's CHECK.
-- A line added in one place and not the others fails the build rather than
-- producing a plan the runs table then refuses.
create or replace function karant_workflow_rows()
returns text[] language sql immutable as $$
  select array[
    'code_review','documentation','requirement_discovery','bug_fixing',
    'feature_development','incident_response','project_coordination',
    'customer_support','accounting_finance','sales_deal_closing'
  ]::text[]
$$;

comment on function karant_workflow_rows() is
  'The ten production lines, as an array a CHECK can use. Must agree with '
  'runs_workflow_row_check (0055) and WORKFLOW_TYPES in v2-model.ts — guards '
  'fails the build on drift, which is 0060''s pattern.';


-- -----------------------------------------------------------------------------
-- 2 — the chain
-- -----------------------------------------------------------------------------
create table run_chains (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs(id) on delete cascade,
  client_id   uuid not null,
  project_id  uuid not null,

  /* What the person actually typed. Quoted from, never paraphrased — §4.2. */
  prompt      text not null,

  /*
    THE ORDERED PLAN. Each entry is a line plus the words that justify it.

      [{ "line": "feature_development", "quote": "Build me an accountant application" }, …]

    §4.3: a line that cannot quote anything does not go in the plan. Storing the
    quote beside the line is what makes that reviewable afterwards rather than a
    claim about what the planner was thinking.

    `plan_lines` is the same list flattened, so the CHECK below can constrain it —
    a CHECK cannot reach inside jsonb and compare against a function's array.
  */
  plan        jsonb  not null default '[]'::jsonb,
  plan_lines  text[] not null default '{}'::text[],

  /*
    Obligations quoted VERBATIM from the prompt — §4.2. They become the closing
    report: which of them the chain actually delivered. Without them, "did we do
    what was asked?" is answered at the end from what the model intended, and
    buildability.ts exists because that is the question a model cannot answer
    about itself.
  */
  obligations jsonb not null default '[]'::jsonb,

  /* Which entry of plan_lines is current. 0 is the first line. */
  position    int not null default 0,

  status      text not null default 'planning' check (status in
                ('planning','running','blocked','done','failed','abandoned')),

  /*
    THE CHAIN'S OWN CEILING, AND IT IS NOT THE SUM OF ITS RUNS.

    `runs.budget_usd` defaults to $5 per run, so a four-line chain otherwise has
    four separate $5 ceilings and no total — which is not a ceiling. The per-run
    fuses stay; this bounds the whole request.

    The default is deliberately generous against a measured worst case of about
    $2.18 for one Opus feature_development run at the estimator's ceiling.
  */
  budget_usd  numeric(10,4) not null default 25.0000,
  spend_usd   numeric(10,4) not null default 0,

  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz,

  foreign key (org_id, project_id) references projects (org_id, id) on delete cascade,
  unique (org_id, id),

  constraint run_chains_prompt_len   check (char_length(prompt) between 1 and 20000),
  constraint run_chains_plan_valid   check (plan_lines <@ karant_workflow_rows()),
  constraint run_chains_plan_len     check (array_length(plan_lines, 1) is null
                                            or array_length(plan_lines, 1) <= 10),
  constraint run_chains_position_ok  check (position >= 0),
  constraint run_chains_spend_ok     check (spend_usd >= 0 and budget_usd >= 0)
);

create index on run_chains (org_id, created_at desc);
create index on run_chains (project_id, created_at desc);
create index on run_chains (org_id) where status in ('planning','running','blocked');

alter table run_chains enable row level security;
alter table run_chains force  row level security;


-- -----------------------------------------------------------------------------
-- 3 — policies
-- -----------------------------------------------------------------------------
--
-- Project-scoped, like every `runs` policy since 0003 — a chain is a request
-- about a project, and a senior assigned elsewhere has no business reading it.
--
-- 0063 is the reason the write bars are stated rather than assumed: `clients`
-- went from 0001 to 2026-08-19 with `is_org_member(org_id)` and nothing else on
-- its DELETE, and a junior with no visible projects could destroy a customer's
-- entire corpus. Every new table states its ladder now.
create policy sel on run_chains for select to authenticated
  using (project_id = any (visible_project_ids()));

/* Starting a chain spends money, so it takes the same clearance as advancing a
   run: 20, the bar `run_events` and `run_gates` already set for a gate. */
create policy ins on run_chains for insert to authenticated
  with check (project_id = any (visible_project_ids())
              and karant_clearance(org_id) >= 20
              and created_by = (select auth.uid()));

create policy upd on run_chains for update to authenticated
  using      (project_id = any (visible_project_ids()) and karant_clearance(org_id) >= 20)
  with check (project_id = any (visible_project_ids()) and karant_clearance(org_id) >= 20);

/*
  NO DELETE POLICY AND NO DELETE GRANT.

  A chain is the record of a request and what it cost — `usage_ledger` rows point
  at its runs. 0063 is the fresh lesson: the destructive verb is the one that
  needs the hardest look, and the safest ladder is the one that has no rung.
  `abandoned` is the status for a chain nobody wants; the row stays.
*/

create policy run_chains_not_agent on run_chains
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

create policy run_chains_not_runner on run_chains
  as restrictive for all to authenticated
  using (not is_runner()) with check (not is_runner());

grant select, insert, update on run_chains to authenticated;


-- -----------------------------------------------------------------------------
-- 4 — the promise 0062 made
-- -----------------------------------------------------------------------------
-- `runs.chain_id` has been a marker since 0062. Now that the table it names
-- exists, it becomes a reference. `runs_chain_id_immutable_trg` (0062) already
-- makes it write-once, so a run cannot be moved between chains.
alter table runs
  add constraint runs_chain_id_fkey
  foreign key (chain_id) references run_chains(id) on delete set null;

comment on column runs.chain_id is
  'Which chain this run is one line of. NULL means a run driven by hand from '
  '/factory-v2, which the outbox trigger ignores. WRITE-ONCE — see '
  'runs_chain_id_immutable() in 0062. ON DELETE SET NULL rather than CASCADE: '
  'run_chains has no delete path, and if one is ever added, losing the runs '
  'would take the evidence of what was spent with it.';

comment on table run_chains is
  'One request walked across several production lines, stopping at every human '
  'gate. A chain of ONE is exactly a /factory-v2 run — CHAINS.md §7 — which is '
  'what lets this be the only path. No credential column: every station runs '
  'inside a person''s request, because every line''s final segment is empty and '
  'a line boundary is always crossed by a person.';
