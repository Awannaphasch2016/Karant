-- ============================================================================
-- 0080 — a sub-processor acknowledgement follows the PROVIDER, and the table
--        refuses a sub-processor nobody acknowledged
--
-- `npm run provider-checks` failed one check on 2026-09-14:
-- `active_third_party_providers reports only what is STILL selected — 2 active
-- vs 3 openrouter setting(s)`. The suite was right that something was wrong,
-- and wrong about what.
--
-- ----------------------------------------------------------------------------
-- WHAT HAPPENED, FROM THE AUDIT TRAIL
-- ----------------------------------------------------------------------------
--
--   2026-08-02  a person selects openrouter-claude-haiku-4-5 for `answer` in
--               test-org, is shown the notice, and acknowledges OpenRouter.
--               provider_acknowledgements row written, acknowledged_by set.
--   2026-09-02  `answer` changes to openrouter-claude-sonnet-5.
--               ai_settings_audit.actor_id is NULL: no signed-in person made
--               it, and no migration or script in this repository mentions
--               that model. It was written from outside the application.
--
-- Same company before and after. OpenRouter was acknowledged for this step and
-- is still the company receiving the documents. But 0023's
-- `active_third_party_providers()` joined acknowledgements to settings on
-- `s.model_id = a.model_id`, so the model swap made OpenRouter DISAPPEAR from
-- the third-party banner for `answer` — while `answer` went on sending every
-- question to OpenRouter.
--
-- A disclosure that fails by HIDING a live sub-processor is failing in the
-- only direction that matters. The opposite error — showing a company that is
-- no longer used — is noise; this one is a customer not being told.
--
-- ----------------------------------------------------------------------------
-- 1 — WHAT "STILL SELECTED" MEANS
-- ----------------------------------------------------------------------------
--
-- 0023's comment on that join reads "still selected, not merely once chosen",
-- and the intent survives unchanged: a provider turned on and then OFF must
-- stop appearing. What changes is the grain. The notice an administrator is
-- shown is about a COMPANY — `noticeFor(provider)`, `PROVIDER_NOTICE_VERSION`,
-- `provider_needs_acknowledgement(p_provider)` all take a provider and never a
-- model — because the risk it discloses is that documents leave for that
-- company. Moving from one of its models to another adds no sub-processor.
--
-- So the join now asks whether the model selected for that step is still FROM
-- the acknowledged provider. Switch the step to Anthropic direct and OpenRouter
-- drops out of the banner, exactly as before. Switch Haiku to Sonnet on
-- OpenRouter and it stays, which it did not.
--
-- The row now reports `s.model_id`, the model ACTUALLY in force, rather than
-- `a.model_id`, the one that was in force when somebody agreed. A banner naming
-- a model the step no longer uses is a smaller version of the same lie.
--
-- This changes a function 0023 defined, which is in the range CLAUDE.md asks to
-- be raised rather than quietly altered. It is raised here, and in the report
-- that accompanies it: the change only ever reports MORE sub-processors than
-- before, never fewer, and it is a new migration rather than an edit to 0023.
--
-- ----------------------------------------------------------------------------
-- 2 — THE TABLE STOPS ACCEPTING A SUB-PROCESSOR NOBODY ACKNOWLEDGED
-- ----------------------------------------------------------------------------
--
-- `src/lib/admin/ai-models.ts` says the acknowledgement is "MANDATORY in the
-- database: 0023's set_ai_model_acknowledged() refuses the write". It refuses
-- a write that goes through IT. `authenticated` holds INSERT and UPDATE on
-- `ai_settings`, and 0006's policies check only that the caller may manage
-- permissions — so a hand-written PostgREST upsert selects a sub-processor
-- with no acknowledgement at all, and a write from outside the application, as
-- on 2026-09-02, never passes through the function either.
--
-- A BEFORE trigger closes both. Triggers fire for every role, `postgres`
-- included, so this is the one place a rule about the table actually binds the
-- table. It refuses an INSERT, or an UPDATE that changes the model, when the
-- model's provider needs acknowledgement and no acknowledgement exists for
-- that provider on that step in that organisation.
--
-- It does not break the legitimate path: `set_ai_model_acknowledged()` writes
-- the acknowledgement FIRST and the setting second, inside one function body
-- ("a failure of the settings write below rolls it back too"), so the row this
-- trigger looks for is already there when the setting arrives.
--
-- It does not strand existing data: checked against the live database before
-- writing this, every current ai_settings row whose provider needs
-- acknowledgement already has one for its provider and step. A BEFORE trigger
-- validates writes, not rows already stored.
--
-- ----------------------------------------------------------------------------
-- THE ONE ASSUMPTION, AND WHAT KEEPS IT TRUE
-- ----------------------------------------------------------------------------
--
-- SQL has no model-to-provider table; `set_ai_model_acknowledged()` takes
-- `p_provider` from its caller. Both halves here therefore read a model's
-- provider from its id: `openrouter-claude-sonnet-5` belongs to `openrouter`.
--
-- Measured against src/lib/ai/catalogue.ts on 2026-09-14: all twelve models
-- from a provider that needs acknowledgement carry that prefix. The three that
-- do not — `claude-opus-5`, `claude-haiku-4-5`, `bge-m3` — are Anthropic and
-- Cloudflare, which need none. A future `openai` model named `gpt-5` would
-- break the assumption silently and in the unsafe direction (`gpt` is not in
-- the list, so the trigger would wave it through), which is why
-- `npm run provider-checks` now asserts the convention against the catalogue.
-- The rule and its assumption fail together or not at all.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1 — the banner matches the provider of what is selected
-- ----------------------------------------------------------------------------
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
         a.provider, a.component_id,
         s.model_id,                          -- what is IN FORCE, not what was agreed to
         a.notice_version, a.acknowledged_by, a.acknowledged_at
    from provider_acknowledgements a
    join ai_settings s
      on s.org_id = a.org_id
     and s.component_id = a.component_id
     /* Still selected FROM THIS PROVIDER. `left(...) =` rather than LIKE:
        `_` is a LIKE wildcard, and a provider id is a literal. */
     and left(s.model_id, length(a.provider) + 1) = a.provider || '-'
   where a.org_id = p_org_id
     and is_org_member(p_org_id)
   order by a.provider, a.component_id, a.acknowledged_at desc;
$$;

grant execute on function active_third_party_providers(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 2 — the table refuses what the function would have refused
-- ----------------------------------------------------------------------------
create or replace function karant_guard_ai_setting_acknowledged()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_provider text := split_part(new.model_id, '-', 1);
begin
  /* A note or timestamp edit on an existing selection is not a new selection,
     and must not be refused for a decision taken before this trigger existed. */
  if tg_op = 'UPDATE' and new.model_id is not distinct from old.model_id then
    return new;
  end if;

  if not provider_needs_acknowledgement(v_provider) then
    return new;
  end if;

  if exists (
    select 1
      from provider_acknowledgements a
     where a.org_id = new.org_id
       and a.component_id = new.component_id
       and a.provider = v_provider
  ) then
    return new;
  end if;

  raise exception
    'Provider % adds a sub-processor to step %, and nobody in this organisation has acknowledged it for that step. Select it on /admin, where the notice is shown and the acknowledgement is recorded.',
    v_provider, new.component_id
    using errcode = '42501';
end;
$$;

create trigger ai_settings_require_acknowledgement
before insert or update on ai_settings
for each row execute function karant_guard_ai_setting_acknowledged();


select karant_lock_down_routines();
