-- ============================================================================
-- 0023 — a provider that adds sub-processors cannot be selected silently
-- ============================================================================
--
-- Phase 1 ships with an admin choice between calling Anthropic directly and
-- routing through OpenRouter (BYOK). They are not equivalent choices, and the
-- difference is not quality — it is WHO TOUCHES THE DOCUMENTS.
--
-- Karant's customers are Thai software houses serving Thai government agencies.
-- The corpus is procurement documents, contracts and MOUs. A security
-- questionnaire asking "which third parties process our documents, and when did
-- that start" is not hypothetical; it is the normal course of that business.
--
-- ----------------------------------------------------------------------------
-- WHY THE ACKNOWLEDGEMENT IS IN THE SAME TRANSACTION AS THE SETTING
-- ----------------------------------------------------------------------------
--
-- The obvious build is a modal in the admin UI: show the warning, require a
-- click, then call the existing setter. That is a speed bump, not a control.
-- It is bypassed by any other caller — a script, a future server action, a
-- second UI — and none of them is doing anything wrong, because nothing in the
-- schema said the acknowledgement was required.
--
-- So `set_ai_model()` is not extended. A NEW function writes the acknowledgement
-- and the setting TOGETHER, and refuses the setting if the provider needs an
-- acknowledgement and none was given. The two cannot come apart, because there
-- is no code path in which they are two operations.
--
-- ----------------------------------------------------------------------------
-- WHY IT IS RECORDED PER CHANGE, NOT ONCE PER ORG
-- ----------------------------------------------------------------------------
--
-- "Has this org ever acknowledged OpenRouter" is the wrong question. The one
-- that gets asked in an audit is "who turned this on, when, and what were they
-- told at the time" — and the answer has to survive the notice text being
-- rewritten six months later.
--
-- So every enable writes a row carrying `notice_version`. Append-only: no
-- UPDATE policy and no DELETE policy exists, for anyone, including an owner. An
-- acknowledgement that can be edited afterwards is not evidence of anything.
--
-- ----------------------------------------------------------------------------
-- WHAT THIS DOES NOT DO
-- ----------------------------------------------------------------------------
--
-- It does not obtain the customer's agreement. It records that an administrator
-- of this organisation stated they had it. Those are different facts and the
-- notice text says so plainly — the point of the record is that the person who
-- said it is named.
-- ============================================================================


create table provider_acknowledgements (
  id              bigint generated always as identity primary key,
  org_id          uuid not null references orgs(id) on delete cascade,

  /*
    The provider, not the model. A model changes often; the sub-processor
    question is about which company receives the bytes.
  */
  provider        text not null,

  /*
    Which text was on screen. Without this, a rewritten notice retroactively
    changes what everyone is recorded as having agreed to.
  */
  notice_version  text not null,

  /** What it was being turned on FOR — captioning, table extraction, answers. */
  component_id    text not null,
  model_id        text not null,

  acknowledged_by uuid references auth.users(id),
  acknowledged_at timestamptz not null default now(),

  constraint provider_ack_shape
    check (provider ~ '^[a-z][a-z0-9_-]{1,39}$'
       and notice_version ~ '^[a-z0-9][a-z0-9._-]{0,39}$'
       and component_id ~ '^[a-z][a-z0-9_]{1,63}$')
);

create index on provider_acknowledgements (org_id, acknowledged_at desc);

alter table provider_acknowledgements enable row level security;

/*
  Readable by any member. Everyone in the org is entitled to know that their
  clients' documents are being routed through a third party, and by whom —
  hiding it from a junior produces exactly the surprise this table exists to
  prevent.
*/
create policy provider_ack_select on provider_acknowledgements
  for select to authenticated
  using (is_org_member(org_id));

/*
  NO INSERT POLICY, DELIBERATELY.

  Rows arrive only through the SECURITY DEFINER function below, in the same
  statement as the setting they justify. A direct INSERT would let a caller
  write an acknowledgement without changing anything — a record of consent for
  an event that never happened.

  And NO UPDATE OR DELETE POLICY, for anyone. Append-only is the whole point.
*/

create policy agent_cage on provider_acknowledgements
  as restrictive for all to authenticated
  using (not is_agent() or org_id = agent_org())
  with check (not is_agent());

grant select on provider_acknowledgements to authenticated;


-- ----------------------------------------------------------------------------
-- Which providers need one
-- ----------------------------------------------------------------------------

/*
  Kept in SQL as well as in the catalogue, and that duplication is deliberate.

  0006 argues — correctly — that the catalogue belongs in TypeScript because it
  is compile-time data. But this predicate is a SAFETY GATE, and a gate that
  lives only in the code being gated is not a gate. If a future caller resolves
  the provider wrongly, or a new provider is added to the catalogue and nobody
  thinks about consent, the database still refuses.

  The list is short and changes rarely. `anthropic` is absent because calling
  Anthropic directly adds no sub-processor beyond the one the customer already
  contracted with.
*/
create or replace function provider_needs_acknowledgement(p_provider text)
returns boolean
language sql
immutable
as $$
  select p_provider in ('openrouter', 'google', 'mistral', 'openai');
$$;

grant execute on function provider_needs_acknowledgement(text) to authenticated;


-- ----------------------------------------------------------------------------
-- The only way to select such a provider
-- ----------------------------------------------------------------------------

/*
  Writes the acknowledgement and the setting together, or writes neither.

  SECURITY DEFINER, AND THE PERMISSION IS THEREFORE RESTATED BELOW.

  The first version was SECURITY INVOKER, on the reasoning that the caller's own
  permissions should decide. That could not work, and the test said so
  immediately: `provider_acknowledgements` has NO INSERT POLICY by design, so an
  invoker-rights function running as an admin was refused its own insert —
  `permission denied for table provider_acknowledgements`.

  The two requirements are in tension and only one resolution keeps both:
    - no direct INSERT, so nobody can record a consent for a change that never
      happened
    - the function must still be able to insert

  So it is DEFINER, and — as with every other definer in this schema — the check
  the policies would have made is restated in plain code. `postgres` owns these
  tables and carries BYPASSRLS: a SECURITY DEFINER function is a hole in RLS by
  construction, and the only question is whether it was dug deliberately and
  filled in.
*/
create or replace function set_ai_model_acknowledged(
  p_org_id         uuid,
  p_component_id   text,
  p_model_id       text,
  p_provider       text,
  p_notice_version text default null,
  p_note           text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  /*
    RLS restated, part 1: 0006's ai_settings policies allow writes only to
    owner and admin, via can_manage_permissions(). Skipped here, this function
    would let any member of any org repoint that org's inference — and, worse,
    silently add a sub-processor to their customers' documents.
  */
  if not can_manage_permissions(p_org_id) then
    raise exception 'only an owner or admin can change AI settings for org %', p_org_id
      using errcode = '42501';
  end if;

  -- RLS restated, part 2: the agent cage. An agent reads the corpus; it does
  -- not choose who processes it.
  if is_agent() then
    raise exception 'an agent principal cannot change AI settings' using errcode = '42501';
  end if;

  if provider_needs_acknowledgement(p_provider) then
    if p_notice_version is null or btrim(p_notice_version) = '' then
      raise exception
        'Provider % adds a sub-processor. Selecting it requires an acknowledgement: pass p_notice_version naming the notice that was shown.',
        p_provider
        using errcode = '42501';
    end if;

    /*
      The acknowledgement is written FIRST and in the same statement block, so
      a failure of the settings write below rolls it back too. A recorded
      consent for a change that did not happen is worse than no record: it
      reads as an enable that someone later "undid" without trace.
    */
    insert into provider_acknowledgements
      (org_id, provider, notice_version, component_id, model_id, acknowledged_by)
    values
      (p_org_id, p_provider, btrim(p_notice_version), p_component_id, p_model_id, (select auth.uid()));
  end if;

  insert into ai_settings (org_id, component_id, model_id, note, updated_by, updated_at)
  values (p_org_id, p_component_id, p_model_id, p_note, (select auth.uid()), now())
  on conflict (org_id, component_id)
  do update set model_id   = excluded.model_id,
                note       = excluded.note,
                updated_by = excluded.updated_by,
                updated_at = now();
end $$;


/*
  What is currently in force, for the persistent banner.

  A banner that reads the SETTING would say "OpenRouter is on". This reads the
  acknowledgement as well, so the banner can say who turned it on and when —
  which is the sentence that actually prompts someone to check whether the
  customer agreement it claims still exists.
*/
create or replace function active_third_party_providers(p_org_id uuid)
returns table (
  provider        text,
  component_id    text,
  model_id        text,
  notice_version  text,
  acknowledged_by uuid,
  acknowledged_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select distinct on (a.provider, a.component_id)
         a.provider, a.component_id, a.model_id,
         a.notice_version, a.acknowledged_by, a.acknowledged_at
    from provider_acknowledgements a
    join ai_settings s
      on s.org_id = a.org_id
     and s.component_id = a.component_id
     and s.model_id = a.model_id          -- still selected, not merely once chosen
   where a.org_id = p_org_id
     and is_org_member(p_org_id)
   order by a.provider, a.component_id, a.acknowledged_at desc;
$$;

grant execute on function active_third_party_providers(uuid) to authenticated;

-- 0011: a new routine carries PUBLIC EXECUTE on this database whatever the
-- default privileges say. Measured twice. Never omit this.
select karant_lock_down_routines();
