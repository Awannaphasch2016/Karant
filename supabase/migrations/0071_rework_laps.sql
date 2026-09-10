-- =============================================================================
-- 0071 — the rework-lap ceiling, per org
-- =============================================================================
--
-- CHAINS.md §6.4, decided 2026-08-13. `MAX_REWORK_LAPS = 2` bounds how many
-- times Verify may send a run back to Execute. `v2-loop.ts` carries the reason:
--
--   "anything a model has failed to fix twice, with the exact problem quoted at
--    it both times, is not going to be fixed by asking a third time — it is
--    going to be fixed by a person, and the run should get out of the way and
--    say so."
--
-- Two of §6.4's four conditions are schema and are here. The other two are a
-- PAGE and are NOT built — see the note at the bottom, which says so rather than
-- letting a reader assume the setting is safe to expose.
--
-- -----------------------------------------------------------------------------
-- 1. A HARD CEILING NO SETTING CAN EXCEED
-- -----------------------------------------------------------------------------
--
-- §6.4: "An admin typing 50 is a budget in a `for` loop." Laps + 1 is the paid
-- station count and, once a sandbox exists, the sandbox run count — so the
-- number multiplies spend linearly and an unbounded column is an unbounded bill.
--
-- The ceiling is 5. Not a round number chosen for looking round: `v2-loop.ts`
-- already sets `MAX_EXECUTE_ITERATIONS = 5` for the OTHER cycle, and a rework
-- ceiling above the iteration ceiling would let the slower, more expensive loop
-- outrun the faster one. `guards` keeps the constant and this CHECK in step —
-- 0060's pattern, and the third time this repository has needed it.
--
-- -----------------------------------------------------------------------------
-- 2. 0006'S PRECEDENT: APPEND-ONLY AUDIT
-- -----------------------------------------------------------------------------
--
-- §6.4 condition 4: "A change to a spend multiplier is exactly the sort of thing
-- that must be attributable later." Same shape as `ai_settings_audit` — a
-- trigger writes it, nothing else can, and it has no UPDATE or DELETE policy.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- the column
-- -----------------------------------------------------------------------------
alter table orgs
  add column if not exists rework_laps smallint not null default 2;

alter table orgs drop constraint if exists orgs_rework_laps_range;
alter table orgs
  add constraint orgs_rework_laps_range check (rework_laps between 0 and 5);

comment on column orgs.rework_laps is
  'How many times Verify may send a run back to Execute — CHAINS.md §6.4. '
  'Default 2, meaning THREE attempts: the initial pass plus two rework laps. '
  'ZERO is legal and means "no rework": Verify reports and the run stops for a '
  'person, which is a coherent thing for an org that would rather read the '
  'findings itself than pay for another lap. The CHECK ceiling is 5 because '
  'v2-loop.ts sets MAX_EXECUTE_ITERATIONS = 5 for the other cycle, and a rework '
  'ceiling above it would let the slower and more expensive loop outrun the '
  'faster one. Laps + 1 is the paid-station count, so this multiplies spend '
  'linearly — which is why it is CHECK-ceilinged and audited rather than a '
  'plain integer somebody can type into.';

-- -----------------------------------------------------------------------------
-- the audit, in 0006's shape
-- -----------------------------------------------------------------------------
create table if not exists rework_laps_audit (
  id         bigint generated always as identity primary key,
  org_id     uuid not null references orgs(id) on delete cascade,
  actor_id   uuid references auth.users(id),
  from_laps  smallint,
  to_laps    smallint not null,
  created_at timestamptz not null default now()
);

create index if not exists rework_laps_audit_org_idx
  on rework_laps_audit (org_id, created_at desc);

comment on table rework_laps_audit is
  'Append-only record of every change to orgs.rework_laps — CHAINS.md §6.4 '
  'condition 4, following 0006''s precedent. Written by a trigger and by '
  'nothing else: there is no INSERT policy for authenticated, so a row cannot '
  'be forged, and no UPDATE or DELETE policy, so one cannot be rewritten or '
  'removed. `actor_id` is NULL when the change was made by a migration or by '
  'psql rather than by a signed-in person, which is a true statement about '
  'those changes rather than a gap.';

create or replace function log_rework_laps_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.rework_laps is distinct from old.rework_laps then
    insert into public.rework_laps_audit (org_id, actor_id, from_laps, to_laps)
    values (new.id, (select auth.uid()), old.rework_laps, new.rework_laps);
  end if;
  return new;
end;
$$;

drop trigger if exists rework_laps_audit_trg on orgs;
create trigger rework_laps_audit_trg
  after update of rework_laps on orgs
  for each row execute function log_rework_laps_change();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
--
-- READ is open to every org member, matching 0006: `runStation` has to resolve
-- the lap ceiling while acting as whoever started the run, and gating the read
-- would mean the station needed elevated credentials — the one thing this
-- codebase refuses. Knowing an org allows two rework laps is not sensitive.
--
-- The column lives on `orgs`, whose policies 0001 already set, so no new policy
-- is added for it and none is needed: a table-level grant covers a column added
-- later, which is the mechanism 0041 records from the other direction.
--
-- WRITE is whatever `orgs` UPDATE already demands. That is deliberately NOT
-- widened here — see the open item below.
alter table rework_laps_audit enable row level security;
alter table rework_laps_audit force row level security;

create policy sel on rework_laps_audit for select to authenticated
  using (is_org_member(org_id));

/* No INSERT, UPDATE or DELETE policy, and no grant for them. The trigger is
   SECURITY DEFINER and writes as the owner; everybody else may only read. */
grant select on rework_laps_audit to authenticated;

create policy rework_laps_audit_not_agent on rework_laps_audit
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

select karant_lock_down_routines();

-- =============================================================================
-- WHAT IS NOT BUILT, STATED SO NOBODY ASSUMES OTHERWISE
-- =============================================================================
--
-- §6.4 has FOUR conditions. Two are above. The other two are a page, and until
-- that page exists this setting has no control and should not be given one:
--
--   2. THE REASON FOR 2 MOVES ONTO THE PAGE. `v2-loop.ts`'s rationale has to sit
--      beside the control, because "a setting whose rationale is invisible gets
--      changed by somebody who never read it".
--   3. THE PAGE STATES THE COST CONSEQUENCE IN THE SAME PLACE. Laps + 1 is the
--      paid-station count; raising it raises spend linearly.
--
-- So the column exists, is ceilinged and is audited, and `runStation` may read
-- it — but nothing in the interface writes it yet. Changing it today means
-- `psql`, which leaves `actor_id` NULL and the audit row says so.
-- =============================================================================
