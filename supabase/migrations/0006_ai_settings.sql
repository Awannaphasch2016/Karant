-- ============================================================================
-- Karant — 0006_ai_settings.sql
-- Which model each org points each AI component at.
--
-- WHAT IS AND IS NOT IN HERE
--
--   The CATALOGUE — which components exist, which models exist, what each can
--   do, and which are on hold — is NOT in this table. It lives in
--   src/lib/ai/catalogue.ts, for the same reason decision_points is a
--   TypeScript constant: it is compile-time data, not tenant data. A table
--   would make every resolution a network round trip and, worse, would make the
--   catalogue globally writable with no org_id — one UPDATE would repoint every
--   tenant's inference at once.
--
--   What IS tenant data is the CHOICE. That is this table: one row per
--   (org, component), written only by an admin, read by anyone who has to
--   resolve a model at runtime.
--
-- WHY component_id AND model_id HAVE NO CHECK CONSTRAINT
--
--   A CHECK listing valid ids would be a second copy of the catalogue, in a
--   different language, updated by a different process. It would drift, and the
--   drift would surface as a failed migration during a deploy.
--
--   Instead the id is validated in the server action against the catalogue
--   BEFORE the write, and resolveModel() falls back to the component default if
--   it ever reads an id it does not recognise. A retired model id therefore
--   degrades to "using the default" rather than taking ingest down for every
--   tenant the moment someone renames a model.
--
--   The constraints below are shape-only: non-empty, bounded, no whitespace.
-- ============================================================================

create table ai_settings (
  org_id       uuid not null references orgs(id) on delete cascade,
  component_id text not null,
  model_id     text not null,

  -- Free-text reason an admin can leave for the next person. Optional, but the
  -- change is auditable either way.
  note         text,

  updated_by   uuid references auth.users(id),
  updated_at   timestamptz not null default now(),

  primary key (org_id, component_id),

  constraint ai_settings_component_shape
    check (component_id ~ '^[a-z][a-z0-9_]{1,63}$'),
  constraint ai_settings_model_shape
    check (model_id ~ '^[a-z0-9][a-z0-9._-]{1,63}$'),
  constraint ai_settings_note_len
    check (note is null or length(note) <= 500)
);

create index on ai_settings (org_id);

comment on table ai_settings is
  'One row per (org, AI component) recording which catalogue model that org '
  'chose. Absence of a row means "use the component default" — do not backfill '
  'defaults, because a stored default and an unset choice are different facts '
  'and only the second one follows the catalogue when the default changes.';


-- ----------------------------------------------------------------------------
-- Audit. Append-only, written by trigger, never by application code.
--
-- Model choice is a spend decision and a data-processor decision at the same
-- time: switching a component from Anthropic to Azure changes who processes a
-- client's documents. When a client's security reviewer asks who authorised
-- that and when, this table is the answer.
-- ----------------------------------------------------------------------------

create table ai_settings_audit (
  id           bigint generated always as identity primary key,
  org_id       uuid not null references orgs(id) on delete cascade,
  actor_id     uuid references auth.users(id),
  component_id text not null,
  from_model   text,
  to_model     text,
  action       text not null check (action in ('set', 'changed', 'cleared')),
  created_at   timestamptz not null default now()
);
create index on ai_settings_audit (org_id, created_at desc);

create or replace function log_ai_setting_change()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into ai_settings_audit (org_id, actor_id, component_id, to_model, action)
      values (new.org_id, (select auth.uid()), new.component_id, new.model_id, 'set');
  elsif tg_op = 'UPDATE' and new.model_id is distinct from old.model_id then
    insert into ai_settings_audit (org_id, actor_id, component_id, from_model, to_model, action)
      values (new.org_id, (select auth.uid()), new.component_id, old.model_id, new.model_id, 'changed');
  elsif tg_op = 'DELETE' then
    insert into ai_settings_audit (org_id, actor_id, component_id, from_model, action)
      values (old.org_id, (select auth.uid()), old.component_id, old.model_id, 'cleared');
  end if;
  return null;
end;
$$;

create trigger ai_settings_audit_trg
  after insert or update or delete on ai_settings
  for each row execute function log_ai_setting_change();


-- ----------------------------------------------------------------------------
-- RLS
--
-- READ is deliberately open to every org member, including a junior and
-- including an agent principal. Knowing that captioning runs on Haiku is not
-- sensitive, and the ingest worker must be able to resolve a model while acting
-- as whoever started the run. Gating the read would mean the worker needed
-- elevated credentials, which is exactly the thing this codebase refuses to do.
--
-- WRITE is admin and owner only — the same capability that grants access to
-- people, because changing a model changes who processes client documents.
-- A manager sees every contract and every cost line and still cannot do this.
-- ----------------------------------------------------------------------------

alter table ai_settings enable row level security;
alter table ai_settings force row level security;
alter table ai_settings_audit enable row level security;
alter table ai_settings_audit force row level security;

create policy sel on ai_settings for select to authenticated
  using (is_org_member(org_id));

create policy ins on ai_settings for insert to authenticated
  with check (can_manage_permissions(org_id));

create policy upd on ai_settings for update to authenticated
  using (can_manage_permissions(org_id))
  with check (can_manage_permissions(org_id));

create policy del on ai_settings for delete to authenticated
  using (can_manage_permissions(org_id));

-- An agent may READ its own org's settings — it has to, to know which model to
-- call — but may never change them. The cage keeps it inside its own org.
create policy agent_cage on ai_settings as restrictive for all to authenticated
  using (not is_agent() or org_id = agent_org())
  with check (not is_agent());

create policy sel on ai_settings_audit for select to authenticated
  using (can_manage_permissions(org_id));
create policy agent_cage on ai_settings_audit as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

grant select, insert, update, delete on ai_settings to authenticated;
grant select on ai_settings_audit to authenticated;
revoke insert, update, delete on ai_settings_audit from authenticated;

grant all on ai_settings, ai_settings_audit to service_role;
grant usage, select on all sequences in schema public to service_role;


-- ----------------------------------------------------------------------------
-- Read helper. Returns every stored choice for the caller's org in one round
-- trip, so a page or a worker resolves the whole catalogue at once instead of
-- issuing one query per component.
-- ----------------------------------------------------------------------------
create or replace function ai_settings_for_org(p_org_id uuid)
returns table (component_id text, model_id text, note text, updated_at timestamptz)
language sql stable
as $$
  select s.component_id, s.model_id, s.note, s.updated_at
  from ai_settings s
  where s.org_id = p_org_id;
$$;

grant execute on function ai_settings_for_org(uuid) to authenticated;
