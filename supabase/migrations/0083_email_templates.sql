-- ============================================================================
-- 0083 — email templates, edited by platform admins in /admin
--
-- Asked for 2026-09-18: "build the email template like Supabase … in /admin".
-- Decided with Nordize the same day, and each choice is load-bearing below:
--
--   WHICH EMAILS   Karant's OWN — the invitation and "you were added to an
--                  organisation". Supabase's sign-up and password-reset mail
--                  stays in the Supabase dashboard; taking it over would mean
--                  a Send Email Hook, and a Karant outage would then stop
--                  every password reset.
--   WHO EDITS      PLATFORM ADMINS ONLY (0007's is_platform_admin()). Every
--                  email leaves under Karant's domain; letting any org owner
--                  write HTML sent to arbitrary addresses is the phishing
--                  relay the invitation security review named.
--   HOW            HTML with placeholders, like Supabase — with guard rails in
--                  src/lib/email/templates.ts, which refuses an invitation that
--                  has lost its link and escapes every inserted value.
--   LANGUAGE       ONE English version per email.
--
-- ----------------------------------------------------------------------------
-- THE TABLE HOLDS EDITS, NOT DEFAULTS
-- ----------------------------------------------------------------------------
--
-- The default wording lives in code, versioned in git beside the placeholders
-- it uses (DEFAULT_TEMPLATES in templates.ts). A row here is an OVERRIDE, and
-- "Reset to default" deletes it. So a fresh database needs no seed, a default
-- improved in code reaches every deployment that never customised it, and the
-- one thing stored is the one thing a person changed.
--
-- ----------------------------------------------------------------------------
-- WHO MAY READ
-- ----------------------------------------------------------------------------
--
-- Every signed-in user may READ a template. The invitation is sent by an ORG
-- admin, through PostgREST as that admin, and has to render the template to
-- send it — a template only platform admins could read would make every
-- invitation fall back to the default without saying so. The content is not a
-- secret: it is the text of an email sent to strangers.
--
-- The HISTORY is platform admins only: it records who changed what.
-- ============================================================================

create table email_templates (
  key         text primary key
              check (key in ('invitation', 'member_added')),
  subject     text not null
              check (char_length(subject) between 1 and 200
                     and subject !~ '[\r\n]'),
  html        text not null
              check (char_length(html) between 1 and 100000),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) on delete set null
);

comment on table email_templates is
  'Platform-admin OVERRIDES of the emails Karant sends (0083). Absent row = the '
  'default in src/lib/email/templates.ts. Keys must agree with TEMPLATE_KEYS there; '
  'email-template-checks compares them.';

-- Append-only record of every change, written by the trigger below and never
-- by a client: nobody holds INSERT on it.
create table email_template_history (
  id          bigint generated always as identity primary key,
  key         text not null,
  action      text not null check (action in ('saved', 'reset')),
  subject     text,
  html        text,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);

create index email_template_history_key_at on email_template_history (key, changed_at desc);

alter table email_templates enable row level security;
alter table email_templates force row level security;
alter table email_template_history enable row level security;
alter table email_template_history force row level security;

create policy sel on email_templates for select to authenticated
  using (true);
create policy ins on email_templates for insert to authenticated
  with check (is_platform_admin());
create policy upd on email_templates for update to authenticated
  using (is_platform_admin()) with check (is_platform_admin());
create policy del on email_templates for delete to authenticated
  using (is_platform_admin());

create policy sel on email_template_history for select to authenticated
  using (is_platform_admin());

-- An agent reads what a person approved; it never writes an email to strangers.
create policy agent_cage on email_templates as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());
create policy agent_cage on email_template_history as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

-- 0008 revoked the blanket grants, so a table created after it is unreachable
-- until its verbs are granted (0077's lesson). History: SELECT only.
grant select, insert, update, delete on email_templates to authenticated;
grant select on email_template_history to authenticated;


-- ----------------------------------------------------------------------------
-- The history, written by the database so no client can skip it or forge it.
-- `changed_by` is auth.uid() — the person, not a value the caller supplies.
-- ----------------------------------------------------------------------------
create or replace function karant_email_template_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.email_template_history (key, action, subject, html, changed_by)
    values (old.key, 'reset', null, null, (select auth.uid()));
    return old;
  end if;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  insert into public.email_template_history (key, action, subject, html, changed_by)
  values (new.key, 'saved', new.subject, new.html, (select auth.uid()));
  return new;
end;
$$;

create trigger email_templates_history_write
before insert or update on email_templates
for each row execute function karant_email_template_history();

create trigger email_templates_history_reset
after delete on email_templates
for each row execute function karant_email_template_history();

select karant_lock_down_routines();
