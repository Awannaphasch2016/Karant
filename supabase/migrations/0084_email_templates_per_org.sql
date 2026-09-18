-- ============================================================================
-- 0084 — EMAIL TEMPLATES BELONG TO AN ORGANISATION
-- ============================================================================
--
-- 0083 kept ONE set of templates for all of Karant, writable by platform
-- admins. Changed 2026-09-18 at the product owner's request: "only Owner or
-- admin can edit the email template" — each organisation's Owner or Admin edits
-- THAT organisation's emails, and an organisation that has edited nothing uses
-- Karant's default (src/lib/email/templates.ts).
--
-- ----------------------------------------------------------------------------
-- WHY PER ORGANISATION, AND NOT ONE SHARED SET THAT OWNERS MAY EDIT
-- ----------------------------------------------------------------------------
--
-- Sign-up is public. Anyone can create an organisation and is its Owner the
-- moment they do. "Any Owner may edit the shared templates" would therefore
-- mean "any stranger may rewrite the email every client receives from Karant's
-- domain". Scoped to the organisation, a stranger's organisation changes only
-- the emails sent on its own behalf.
--
-- WHAT THAT STILL ALLOWS, said so nobody assumes otherwise: an organisation's
-- Owner can put their own words and their own links in an email that leaves
-- from Karant's domain, to the people THEY add. The guard rails from 0083
-- (the required link, no scripts, every value escaped) still hold. Which links
-- an organisation may use is a separate decision, and it matters most for
-- invitations (#125), whose recipient can be any address.
--
-- ----------------------------------------------------------------------------
-- WHO IS "OWNER OR ADMIN"
-- ----------------------------------------------------------------------------
--
-- The primary role in `org_members` is `owner` or `admin`, or an additional
-- `admin` role in `member_roles` (0082). Owner is never an additional role
-- (0082 §2), so there is nothing else to read. ROLE KEYS, not a clearance
-- threshold: `project_manager` shares the admin rank on the ladder and is
-- deliberately not included, because the rule as asked names two roles.
--
-- ----------------------------------------------------------------------------
-- ROWS FROM 0083
-- ----------------------------------------------------------------------------
--
-- A row from 0083 belongs to no organisation and cannot be given one. 0083
-- reached karant-stage only, and nothing but the rolled-back checks ever wrote
-- to it, so both tables are emptied here — said rather than done silently.
-- TRUNCATE, not DELETE: DELETE would fire the history trigger for rows that are
-- about to be dropped with the history anyway.
--
-- ----------------------------------------------------------------------------
-- THE HISTORY'S org_id HAS NO FOREIGN KEY, DELIBERATELY
-- ----------------------------------------------------------------------------
--
-- Deleting an organisation cascades to its templates, and the AFTER DELETE
-- trigger then writes a 'reset' row naming that organisation. With a foreign
-- key, that insert would reference the row being deleted and fail — and take
-- the organisation's deletion down with it. The history is a record, like
-- `changed_by` (also no key); a deleted organisation's rows stay, readable by
-- nobody through the API, since nobody is its Owner or Admin any more.
-- ============================================================================

drop policy if exists sel on email_templates;
drop policy if exists ins on email_templates;
drop policy if exists upd on email_templates;
drop policy if exists del on email_templates;
drop policy if exists sel on email_template_history;

truncate email_templates, email_template_history;

alter table email_templates drop constraint email_templates_pkey;
alter table email_templates
  add column org_id uuid not null references orgs(id) on delete cascade;
alter table email_templates add primary key (org_id, key);

alter table email_template_history add column org_id uuid not null;
drop index if exists email_template_history_key_at;
create index email_template_history_org_key_at
  on email_template_history (org_id, key, changed_at desc);

comment on table email_templates is
  'An organisation''s OVERRIDES of the emails Karant sends on its behalf (0084). '
  'Absent row = the default in src/lib/email/templates.ts. Written by that '
  'organisation''s Owner or Admin only. Keys must agree with TEMPLATE_KEYS there; '
  'email-template-checks compares them.';

-- ----------------------------------------------------------------------------
-- Owner or Admin of this organisation
-- ----------------------------------------------------------------------------

create or replace function karant_is_org_owner_or_admin(check_org uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from org_members
    where org_id = check_org
      and user_id = (select auth.uid())
      and role in ('owner', 'admin')
  ) or exists (
    select 1 from member_roles
    where org_id = check_org
      and user_id = (select auth.uid())
      and role_key = 'admin'
  );
$$;

comment on function karant_is_org_owner_or_admin(uuid) is
  'True when the caller''s primary role in the organisation is owner or admin, '
  'or they hold admin as an additional role (0082). Role keys, not a clearance '
  'threshold: project_manager shares the rank and is not included (0084).';

-- ----------------------------------------------------------------------------
-- Policies. Every member of the organisation may READ its templates — whoever
-- adds a person must be able to render the email, and the onboard route builds
-- the same draft. Only its Owner or Admin may write, or read the history.
-- The restrictive agent_cage policies from 0083 are untouched.
-- ----------------------------------------------------------------------------

create policy sel on email_templates for select to authenticated
  using (is_org_member(org_id));

create policy ins on email_templates for insert to authenticated
  with check (karant_is_org_owner_or_admin(org_id));

create policy upd on email_templates for update to authenticated
  using (karant_is_org_owner_or_admin(org_id))
  with check (karant_is_org_owner_or_admin(org_id));

create policy del on email_templates for delete to authenticated
  using (karant_is_org_owner_or_admin(org_id));

create policy sel on email_template_history for select to authenticated
  using (karant_is_org_owner_or_admin(org_id));

-- ----------------------------------------------------------------------------
-- The history trigger, now recording the organisation. Still SECURITY
-- DEFINER, still the writer's own id from auth.uid() — never a value a client
-- supplied.
-- ----------------------------------------------------------------------------

create or replace function karant_email_template_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.email_template_history (org_id, key, action, subject, html, changed_by)
    values (old.org_id, old.key, 'reset', null, null, (select auth.uid()));
    return old;
  end if;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  insert into public.email_template_history (org_id, key, action, subject, html, changed_by)
  values (new.org_id, new.key, 'saved', new.subject, new.html, (select auth.uid()));
  return new;
end;
$$;

select karant_lock_down_routines();
