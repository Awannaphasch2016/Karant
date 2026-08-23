-- ============================================================================
-- 0050 — ATTACHMENTS ON A BRIEF, AND GOING BACK A GATE
--
-- Two small things a person asked for after using the factory:
--
--   run_attachments   files attached to a brief, for detail a sentence cannot
--                     carry — a sketch of the layout, an existing schema, a
--                     sample of the data
--   gate.reopened     a `run_events` type, so going BACK is recorded as its
--                     own act rather than looking like ordinary progress
--
-- ----------------------------------------------------------------------------
-- WHY ATTACHMENTS ARE NOT DOCUMENTS
-- ----------------------------------------------------------------------------
--
-- `documents` is the CORPUS: ingested, chunked, embedded, and quotable as
-- evidence with a resolvable citation. An attachment is none of those things.
-- It is context a person handed to one run, and it must never become something
-- `cite.ts` can quote back as though a client had written it — the same rule
-- `docs/spec/FACTORY.md` §9 states for factory output, arriving from the other
-- direction.
--
-- So: run-scoped, never chunked, never embedded, never retrieved. It reaches a
-- model as part of the brief and nowhere else, and `extracted_text` is capped
-- because a 200-page PDF pasted into a prompt is a bill, not a detail.
-- ============================================================================


create table run_attachments (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references orgs(id) on delete cascade,
  run_id         uuid not null references runs(id) on delete cascade,

  filename       text not null check (length(filename) between 1 and 255),
  media_type     text not null,
  byte_size      bigint not null check (byte_size >= 0),
  sha256         text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  r2_key         text collate "C" not null,

  /*
    What a model actually sees. NULL when nothing could be read — a scan with no
    text layer, say — and that is reported rather than silently treated as an
    empty file, because "this attachment contributed nothing" is a fact the
    person who attached it needs.
  */
  extracted_text text check (extracted_text is null or length(extracted_text) <= 20000),
  extract_note   text,

  created_by     uuid references auth.users(id),
  created_at     timestamptz not null default now(),

  foreign key (org_id, run_id) references runs (org_id, id) on delete cascade
);

create index run_attachments_run_idx on run_attachments (run_id, created_at);

alter table run_attachments enable row level security;
alter table run_attachments force  row level security;

create policy run_attachments_sel on run_attachments
  for select to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_attachments.run_id
      and r.project_id = any(visible_project_ids())
  ));

create policy run_attachments_ins on run_attachments
  for insert to authenticated
  with check (
    is_org_member(org_id)
    and karant_clearance(org_id) >= 20
    and created_by = (select auth.uid())
    and exists (
      select 1 from runs r
      where r.id = run_attachments.run_id
        and r.org_id = run_attachments.org_id
        and r.project_id = any(visible_project_ids())
    )
  );

/* Removable while a run is still being drafted — a person attaches the wrong
   file and should not have to start again. No UPDATE: the bytes and the hash
   are what they are, and an attachment whose content could be edited after a
   gate read it would make the gate log describe something that no longer
   exists. */
create policy run_attachments_del on run_attachments
  for delete to authenticated
  using (exists (
    select 1 from runs r
    where r.id = run_attachments.run_id
      and r.project_id = any(visible_project_ids())
      and karant_clearance(r.org_id) >= 20
  ));

create policy run_attachments_cage on run_attachments
  as restrictive for all to authenticated
  using (not is_agent() or (org_id = agent_org() and run_id = agent_run()))
  with check (not is_agent() or (org_id = agent_org() and run_id = agent_run()));

/* A runner never sees a brief, let alone the files attached to one. Only the
   generated code crosses to it (docs/spec/RUNNER.md §6), and that rule is what
   closes the NDA question for the sandbox transport. */
create policy run_attachments_not_runner on run_attachments
  as restrictive for all to authenticated
  using (not is_runner()) with check (not is_runner());

grant select, insert, delete on run_attachments to authenticated;


-- ----------------------------------------------------------------------------
-- gate.reopened
--
-- Going BACK is not progress and must not read as it. `run_gates` already
-- records every press append-only, but a log showing 1,2,3,4,5,3,4,5 does not
-- say which of those threes was a person changing their mind. This event does.
--
-- Constraint name read from pg_constraint, not guessed — 0046 established that
-- habit for this exact table.
-- ----------------------------------------------------------------------------

alter table run_events drop constraint if exists run_events_type_check;

alter table run_events add constraint run_events_type_check check (type in (
  'run.created','segment.started','segment.done','ask.raised',
  'ask.answered','artifact.written','precedent.looked_up',
  'budget.warning','run.ended','run.failed',
  'gate.opened',
  -- A person went BACK. payload names the gate they returned to and why.
  'gate.reopened'
));

comment on table run_attachments is
  'Files a person attached to ONE run''s brief. Never chunked, never embedded, '
  'never retrieved, and never quotable as evidence — that is what `documents` '
  'is for. docs/spec/FACTORY.md §9, from the other direction.';
