-- ============================================================================
-- 0046 — FACTORY PREREQUISITES
--
-- Three changes to objects created in 0001 and 0003. Each was raised and
-- approved individually rather than assumed, because CLAUDE.md requires it for
-- anything inside 0001–0038.
--
--   1. run_events.type gains 'gate.opened'.
--   2. visible_project_ids(uuid) — a NEW org-scoped overload. The zero-argument
--      function is left exactly as it was.
--   3. karant_whoami() gains a deterministic ORDER BY, and reports a per-org
--      project count instead of a union across every org.
--
-- ----------------------------------------------------------------------------
-- WHY ANY OF THIS IS NEEDED
-- ----------------------------------------------------------------------------
--
-- org_members has primary key (org_id, user_id), so a person has always been
-- able to belong to several orgs, and karant_whoami() has always returned one
-- row per membership — it has no LIMIT. The database has supported multi-org
-- since 0001.
--
-- The APPLICATION never believed it. Six call sites take whoami?.[0], and
-- because the function had no ORDER BY, "row zero" was whatever Postgres felt
-- like returning and could differ between two requests in one session. The
-- worst of them is src/app/(app)/admin/ai-actions.ts, which resolves the org
-- whose AI settings it then CHANGES — so a three-org owner could edit the wrong
-- org's model and 0006's append-only audit would record it faithfully as a
-- deliberate act.
--
-- 2 and 3 are what let the org switcher pick a stable default. They do not make
-- the switcher safe: RLS does that, exactly as before. Ordering decides a
-- FALLBACK, never an authorisation.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. run_events.type — 'gate.opened'
--
-- The eight Software Factory gates are the only column in the system that
-- carries authority (docs/spec/FACTORY.md §2). runs.current_function is a label
-- and says so in capitals in 0001; asks.reason is computed by orchestrator code
-- precisely so a model cannot write it. A gate is opened by a human or it is
-- not opened — and an audit trail for that had nowhere to live, because this
-- CHECK is closed.
--
-- Constraint name read from pg_constraint on 2026-08-06, not guessed:
-- 'run_events_type_check'. The ADD revalidates every existing row; all ten
-- previous values remain in the list, so nothing can fail.
-- ----------------------------------------------------------------------------

alter table run_events drop constraint if exists run_events_type_check;

alter table run_events add constraint run_events_type_check check (type in (
  'run.created','segment.started','segment.done','ask.raised',
  'ask.answered','artifact.written','precedent.looked_up',
  'budget.warning','run.ended','run.failed',
  -- A human advanced runs.stage. payload names the gate and the actor.
  -- run_events_payload_small caps payload at 8 KB — keep it to identifiers.
  'gate.opened'
));


-- ----------------------------------------------------------------------------
-- 2. visible_project_ids(uuid) — the org-scoped overload
--
-- The zero-argument function aggregates across EVERY org the caller belongs to.
-- That is correct for the RLS predicates that already reference it, and it is
-- the reason it is not being touched: changing what it returns would change
-- what those policies admit, which is a far larger decision than this one.
--
-- What it cannot do is answer "how many projects can this person see IN THIS
-- ORG", which is the only question a per-org row in whoami is asking.
--
-- SECURITY DEFINER with search_path = public, pg_temp — identical to the
-- zero-arg version, and required: the body calls role_rank(text), which was
-- read from pg_proc on 2026-08-06 and has NO SET clause of its own. A
-- search_path = '' function may not call such a helper, because Postgres
-- inlines a simple LANGUAGE sql body and parses it in the CALLER's search_path
-- (0043, 0044). 'public' being on the path is what makes the unqualified call
-- legal here.
--
-- The predicate is the existing one plus an org filter, so this is strictly
-- NARROWER than the zero-arg version. It cannot widen anyone's visibility.
-- ----------------------------------------------------------------------------

create or replace function visible_project_ids(check_org uuid)
returns uuid[]
language sql stable security definer
set search_path = public, pg_temp
as $$
  select coalesce(array_agg(p.id), '{}'::uuid[])
  from projects p
  join org_members m
    on m.org_id = p.org_id
   and m.user_id = (select auth.uid())
  where p.org_id = check_org
    and (
      -- manager and owner: every project in the org
      role_rank(m.role) >= 30
      -- senior and junior: only what they are assigned to
      or exists (
        select 1 from project_members pm
        where pm.project_id = p.id
          and pm.user_id = (select auth.uid())
      )
    );
$$;

revoke all on function visible_project_ids(uuid) from public;
grant execute on function visible_project_ids(uuid) to authenticated;

comment on function visible_project_ids(uuid) is
  'Projects the caller can see WITHIN one org. The zero-argument overload '
  'returns the union across every org they belong to and is what RLS policies '
  'reference; this one exists for per-org reporting and must never replace it.';


-- ----------------------------------------------------------------------------
-- 3. karant_whoami() — deterministic order, honest per-org counts
--
-- Two changes, and only two. The signature, the volatility and the absence of
-- SECURITY DEFINER are all unchanged.
--
--   ORDER BY o.name, o.id
--     o.name alone is not enough: two orgs may share a name, and then the order
--     is undefined again for exactly the people most likely to hit it.
--
--     This gives callers a STABLE default. It does not make row zero correct —
--     getCurrentOrg() resolves the karant-org cookie against the full result
--     set, and the ordering only decides what happens when the cookie is absent
--     or names an org the person is not in. A caller that applies its own
--     ORDER BY wins, which is right.
--
--   visible_project_ids(o.id) instead of visible_project_ids()
--     The old call is org-blind, so N membership rows each reported the SAME
--     union count. A 5+7+2 owner saw 14 three times, and /mcp renders that
--     number. Single-org users see no change whatsoever — for them the union
--     and the per-org count are the same set.
--
-- NOT changed: no SET search_path clause is added. This function is not
-- SECURITY DEFINER, so it already runs with the caller's privileges and RLS
-- applied; the hazard that 0044 fixed for is_agent() does not apply. Adding one
-- would also defeat inlining, and 0044 measured that cost at +2.0% to +5.4%
-- rather than assuming it was free. If a SET is ever wanted here, measure it.
-- ----------------------------------------------------------------------------

create or replace function karant_whoami()
returns table (
  user_id            uuid,
  org_id             uuid,
  org_name           text,
  role               text,
  clearance          smallint,
  visible_projects   int,
  can_see_commercial boolean,
  can_answer_asks    boolean,
  can_approve_risky  boolean,
  can_see_costs      boolean,
  can_manage_people  boolean
)
language sql stable
as $$
  select
    (select auth.uid()),
    o.id, o.name, m.role, role_rank(m.role),
    coalesce(array_length(visible_project_ids(o.id), 1), 0),
    role_rank(m.role) >= 30,
    role_rank(m.role) >= 20,
    role_rank(m.role) >= 30,
    role_rank(m.role) >= 30,
    can_manage_permissions(o.id)
  from org_members m
  join orgs o on o.id = m.org_id
  where m.user_id = (select auth.uid())
  order by o.name, o.id;
$$;

grant execute on function karant_whoami() to authenticated;


-- ----------------------------------------------------------------------------
-- Mandatory. ALTER DEFAULT PRIVILEGES does not stop a newly created function
-- carrying the built-in PUBLIC EXECUTE grant on this database — measured twice,
-- recorded in 0011's header. db-checks check 7 fails if this is forgotten.
-- ----------------------------------------------------------------------------

select karant_lock_down_routines();
