-- ============================================================================
-- 0047 — THE SOFTWARE FACTORY'S OWN OBJECTS
--
-- New tables and one new function. NOTHING in 0001–0046 is altered — and two of
-- the four objects below have the shape they have precisely so that stays true.
--
--   run_gates          the eight human gates. Append-only. An agent cannot
--                      write one, and the database is what stops it.
--   workflow_artifacts what a run produced, and what was asserted about it
--   factory_switch     the maintenance stop, per org, with its own audit
--   user_preferences   guidance density (docs/spec/FACTORY.md §13)
--   factory_is_open()  read by a POLICY, so a stale tab cannot start work
--
-- ----------------------------------------------------------------------------
-- WHY THE GATE IS NOT A COLUMN ON `runs`
-- ----------------------------------------------------------------------------
--
-- FACTORY.md §2 states the governing rule: a gate is opened by a human, or it
-- is not opened. It also states the consequence — if any path lets a model
-- advance one, the field is `current_function` with fewer values and should be
-- deleted rather than kept as decoration.
--
-- `runs.stage` could not have honoured that. 0008 grants table-level UPDATE on
-- `runs` to `authenticated`, and the agent cage on that table is CONDITIONAL:
--
--   using (not is_agent() or (org_id = agent_org() and id = agent_run()))
--
-- so an agent may update its OWN run — by design, it is how a segment records
-- its own progress. Any column added there inherits that, including one whose
-- entire purpose is to be beyond the model's reach. Fixing it would have meant
-- revoking the table grant and enumerating every writable column of `runs`
-- (the 0041 lesson), which touches 0008 and risks silently breaking a write
-- nobody enumerated.
--
-- A separate table costs nothing and gets a RESTRICTIVE `not is_agent()` with
-- no escape clause. The rule is then enforced by Postgres rather than by an
-- `if` in TypeScript that a later refactor can drop.
--
-- ----------------------------------------------------------------------------
-- WHY GUIDANCE IS NOT A COLUMN ON `profiles`
-- ----------------------------------------------------------------------------
--
-- 0007 ends with `revoke insert, update, delete on profiles from authenticated`.
-- That table is a MIRROR of `auth.users`, maintained by a trigger; nobody edits
-- it, and that is deliberate. A user-writable preference column would have
-- required granting UPDATE back, which reopens a door 0007 closed on purpose.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. factory_switch — the maintenance stop
--
-- NOT in `ai_settings`, though it was proposed there for the free audit trail.
-- That table's constraints are `component_id ~ '^[a-z][a-z0-9_]{1,63}$'` and
-- `model_id ~ '^[a-z0-9][a-z0-9._-]{1,63}$'` — it maps a component to a MODEL.
-- Storing 'off' in a model column is a lie the shape check happens to permit.
--
-- Absence means open. A row is written only when someone closes the factory, so
-- the default costs no rows and no migration for existing orgs.
-- ----------------------------------------------------------------------------

create table factory_switch (
  org_id     uuid primary key references orgs(id) on delete cascade,
  is_open    boolean not null default true,
  -- What to tell people while it is shut. Shown on the red band.
  note       text check (note is null or length(note) <= 500),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table factory_switch_audit (
  id         bigint generated always as identity primary key,
  org_id     uuid not null references orgs(id) on delete cascade,
  actor_id   uuid references auth.users(id),
  action     text not null check (action in ('opened', 'closed')),
  note       text,
  created_at timestamptz not null default now()
);

alter table factory_switch       enable row level security;
alter table factory_switch       force  row level security;
alter table factory_switch_audit enable row level security;
alter table factory_switch_audit force  row level security;

-- Everyone in the org may READ it: a person needs to know why the factory is
-- shut, and the note is the only place that says.
create policy factory_switch_sel on factory_switch
  for select to authenticated using (is_org_member(org_id));

-- Closing the factory stops everyone's work. Admin and owner only — the same
-- bar 0004 sets for changing what people may do.
create policy factory_switch_ins on factory_switch
  for insert to authenticated
  with check (can_manage_permissions(org_id) and updated_by = (select auth.uid()));

create policy factory_switch_upd on factory_switch
  for update to authenticated
  using (can_manage_permissions(org_id))
  with check (can_manage_permissions(org_id) and updated_by = (select auth.uid()));

create policy factory_switch_sel_audit on factory_switch_audit
  for select to authenticated using (is_org_member(org_id));

create policy factory_switch_ins_audit on factory_switch_audit
  for insert to authenticated
  with check (can_manage_permissions(org_id) and actor_id = (select auth.uid()));

/*
  No DELETE and no UPDATE policy on the audit, and none will be added. "Who
  stopped production, and when" is worth nothing if the person who stopped it
  can tidy it away afterwards. Same reasoning as `ai_settings_audit` in 0006.
*/

create policy factory_switch_not_agent on factory_switch
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

create policy factory_switch_audit_not_agent on factory_switch_audit
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant select, insert, update on factory_switch to authenticated;
grant select, insert on factory_switch_audit to authenticated;


-- ----------------------------------------------------------------------------
-- 2. factory_is_open() — read by a POLICY, not by a page
--
-- A red band that only recolours lets a stale tab start a run mid-maintenance.
-- This is called from `run_gates`' INSERT policy, so the refusal happens in the
-- database and no code path can forget it.
--
-- SECURITY DEFINER with its own SET: it reads `factory_switch`, which has RLS,
-- and a policy predicate evaluating another table's policies is both slow and
-- circular. `search_path = public, pg_temp` because it qualifies nothing.
-- ----------------------------------------------------------------------------

create or replace function factory_is_open(check_org uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  -- Absent means open. Only a deliberate close writes a row.
  select coalesce((select is_open from factory_switch where org_id = check_org), true);
$$;

revoke all on function factory_is_open(uuid) from public;
grant execute on function factory_is_open(uuid) to authenticated;

comment on function factory_is_open(uuid) is
  'Whether the Software Factory accepts work for this org. Read by run_gates'' '
  'INSERT policy so a stale browser tab cannot start a run during maintenance.';


-- ----------------------------------------------------------------------------
-- 3. run_gates — the eight human gates
--
-- APPEND-ONLY, and there is no unique constraint on (run_id, stage) on purpose.
-- A run legitimately revisits a gate: FACTORY.md §5 sends a failed Validate
-- back to gate 3 rather than failing the run, so gate 3 can be opened more than
-- once and a unique key would make the second press an error.
--
-- Pressing Continue twice therefore writes two rows. That is a log doing its
-- job, and it is NOT how double-billing is prevented — `usage_ledger`'s
-- idempotency key is `{run_id}:{stage}`, which already refuses the second
-- charge (§10). Two facts, two mechanisms; conflating them would make the log
-- lie about what the human actually did.
--
-- The current gate is the stage of the most recent row.
-- ----------------------------------------------------------------------------

create table run_gates (
  id        bigint generated always as identity primary key,
  org_id    uuid not null references orgs(id) on delete cascade,
  run_id    uuid not null references runs(id) on delete cascade,
  stage     smallint not null check (stage between 1 and 8),
  -- Never defaulted to auth.uid(). A default is a convenience that would let a
  -- row be written without anyone naming who opened the gate.
  opened_by uuid not null references auth.users(id),
  -- Small, and capped for the same reason run_events.payload is: this rides
  -- Realtime, where a database-change payload is capped at 1024 KB on every plan.
  detail    jsonb not null default '{}'::jsonb,
  opened_at timestamptz not null default now(),
  constraint run_gates_detail_small check (pg_column_size(detail) < 4096),
  foreign key (org_id, run_id) references runs (org_id, id) on delete cascade
);

create index run_gates_run_idx on run_gates (run_id, id desc);

alter table run_gates enable row level security;
alter table run_gates force  row level security;

create policy run_gates_sel on run_gates
  for select to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_gates.run_id
      and r.project_id = any(visible_project_ids())
  ));

/*
  THE LOAD-BEARING POLICY OF THIS MIGRATION.

  Four conditions, and each refuses a different thing:

    opened_by = auth.uid()   nobody opens a gate in someone else's name
    the run is visible       and reachable at this person's clearance — the same
                             predicate `upd on runs` uses, so a gate cannot be
                             opened on a run its opener could not have started
    clearance >= 20          senior and above, matching who may advance a run
    factory_is_open(org_id)  maintenance refuses in the database, not in the UI

  There is deliberately no UPDATE and no DELETE policy. A gate that has been
  opened is a fact about a person, and it stays.
*/
create policy run_gates_ins on run_gates
  for insert to authenticated
  with check (
    opened_by = (select auth.uid())
    and is_org_member(org_id)
    and karant_clearance(org_id) >= 20
    and factory_is_open(org_id)
    and exists (
      select 1 from runs r
      where r.id = run_gates.run_id
        and r.org_id = run_gates.org_id
        and r.project_id = any(visible_project_ids())
    )
  );

/*
  UNCONDITIONAL. Every other agent cage in this schema carries an escape clause
  letting an agent act on its own run; this one does not, and that difference is
  the entire reason the table exists rather than a column on `runs`.

  An agent may do all the work behind a gate. It may never open one.
*/
create policy run_gates_not_agent on run_gates
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

-- SELECT and INSERT only. No UPDATE, no DELETE — not revoked afterwards, simply
-- never granted, which is the 0041 lesson stated the other way round.
grant select, insert on run_gates to authenticated;

comment on table run_gates is
  'One row per Software Factory gate opened by a person. Append-only, and the '
  'agent cage here has NO escape clause: an agent may do the work behind a '
  'gate and may never open one. docs/spec/FACTORY.md §2 and §5.';


-- ----------------------------------------------------------------------------
-- 4. workflow_artifacts — what a run produced, and what was asserted about it
--
-- `validation` is one entry per assertion, never a bare boolean: FACTORY.md §5
-- requires the failing check to be nameable, with expected against actual, or
-- gate 5's "fix the input / try again" fork cannot be rendered.
--
-- `validated_ok` is nullable on purpose — an artifact exists between being
-- written and being checked, and NULL says "not yet asked" where `false` would
-- say "asked, and it failed".
--
-- The agent cage here is the RUN-SCOPED one, unlike run_gates. Producing an
-- artifact is work, and work is what agents are for.
-- ----------------------------------------------------------------------------

create table workflow_artifacts (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references orgs(id) on delete cascade,
  run_id       uuid not null references runs(id) on delete cascade,
  stage        smallint not null check (stage between 1 and 8),
  filename     text not null check (length(filename) between 1 and 255),
  media_type   text not null,
  byte_size    bigint not null check (byte_size >= 0),
  sha256       text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  -- `collate "C"` to match `documents.storage_key`: an R2 key is a byte string,
  -- and a locale-aware collation would order and compare it by language rules.
  r2_key       text collate "C" not null,
  validation   jsonb not null default '[]'::jsonb,
  validated_ok boolean,
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now(),
  constraint workflow_artifacts_validation_small check (pg_column_size(validation) < 8192),
  foreign key (org_id, run_id) references runs (org_id, id) on delete cascade,
  unique (org_id, id)
);

create index workflow_artifacts_run_idx on workflow_artifacts (run_id, created_at desc);

alter table workflow_artifacts enable row level security;
alter table workflow_artifacts force  row level security;

create policy workflow_artifacts_sel on workflow_artifacts
  for select to authenticated
  using (exists (
    select 1 from runs r
    where r.id = workflow_artifacts.run_id
      and r.project_id = any(visible_project_ids())
  ));

create policy workflow_artifacts_ins on workflow_artifacts
  for insert to authenticated
  with check (
    is_org_member(org_id)
    and karant_clearance(org_id) >= 20
    and exists (
      select 1 from runs r
      where r.id = workflow_artifacts.run_id
        and r.org_id = workflow_artifacts.org_id
        and r.project_id = any(visible_project_ids())
    )
  );

-- Validation results are written after the file exists, so UPDATE is needed —
-- but only for the verdict. The bytes, the hash and the key never change: an
-- artifact whose sha256 could be edited would be an artifact nobody could trust.
create policy workflow_artifacts_upd on workflow_artifacts
  for update to authenticated
  using (exists (
    select 1 from runs r
    where r.id = workflow_artifacts.run_id
      and r.project_id = any(visible_project_ids())
  ))
  with check (exists (
    select 1 from runs r
    where r.id = workflow_artifacts.run_id
      and r.project_id = any(visible_project_ids())
  ));

create policy workflow_artifacts_cage on workflow_artifacts
  as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and run_id = agent_run()))
  with check (not is_agent() or (org_id = agent_org() and run_id = agent_run()));

grant select, insert on workflow_artifacts to authenticated;
/*
  COLUMN-LEVEL UPDATE, and the reason is 0041's, restated.

  A table-level UPDATE grant covers every column, so the policy above would be
  the only thing standing between a caller and rewriting `sha256` or `r2_key` on
  an artifact that has already been validated and released. Enumerating the two
  columns that legitimately change afterwards means the rest are protected by
  never having been granted, rather than by a revoke that cannot subtract.
*/
grant update (validation, validated_ok) on workflow_artifacts to authenticated;


-- ----------------------------------------------------------------------------
-- 5. user_preferences — guidance density
--
-- FACTORY.md §13: 'full' by default, every role may change it, and it grants
-- nothing. A junior can turn guidance down; forcing a permanent tutorial on
-- someone experienced is patronising, and people learn a system faster when
-- they control how much of it talks to them.
--
-- A table rather than a cookie because this follows a person to a new laptop,
-- and because the factory will want more of these — a cookie would have to
-- become a JSON blob to hold the second one.
-- ----------------------------------------------------------------------------

create table user_preferences (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  guidance text not null default 'full' check (guidance in ('full', 'brief')),
  updated_at timestamptz not null default now()
);

alter table user_preferences enable row level security;
alter table user_preferences force  row level security;

-- Yours, and nobody else's — not an admin's. This carries no authority, so
-- there is nothing here anyone else needs to see or set.
create policy user_preferences_sel on user_preferences
  for select to authenticated using (user_id = (select auth.uid()));

create policy user_preferences_ins on user_preferences
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy user_preferences_upd on user_preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy user_preferences_not_agent on user_preferences
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant select, insert on user_preferences to authenticated;
grant update (guidance, updated_at) on user_preferences to authenticated;


-- ----------------------------------------------------------------------------
-- Mandatory. ALTER DEFAULT PRIVILEGES does not stop a newly created function
-- carrying the built-in PUBLIC EXECUTE grant on this database — measured twice,
-- recorded in 0011's header. db-checks check 7 fails if this is forgotten.
-- ----------------------------------------------------------------------------

select karant_lock_down_routines();
