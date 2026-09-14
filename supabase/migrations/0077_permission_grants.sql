-- ============================================================================
-- 0077 — the grants 0076 needed and did not have
--
-- `npm run permission-checks` failed 8 of 21 on the first run, and every one of
-- the eight was the same sentence: `permission denied for table
-- role_permissions`. Not an RLS refusal — RLS was never reached. The table
-- had no GRANT at all, so Postgres refused before a policy was consulted.
--
-- 0008 is why. It revoked the blanket `grant all on tables to authenticated`
-- that Supabase's bootstrap hands out and set ALTER DEFAULT PRIVILEGES so
-- future tables get nothing — deliberately, so the boundary stays in the
-- policies rather than in the grant table. The consequence, and it is the whole
-- point of that migration, is that a table created afterwards is UNREACHABLE
-- until somebody says which verbs `authenticated` may attempt on it.
--
-- 0071 and 0074 both carry the same line for the same reason. 0076 did not, and
-- nothing but a behavioural suite could have noticed: the schema is correct, the
-- policies are correct, every type checks, and the screen would have reported
-- "permission denied" to an admin looking at a table they own.
--
-- WHAT A GRANT DOES AND DOES NOT DECIDE. It says which verbs may be ATTEMPTED.
-- Every attempt is then filtered or refused by 0076's policies: read is any org
-- member, write is the `manage_permissions` capability, and the agent cage is
-- RESTRICTIVE over both. Widening a grant does not widen access; withholding
-- one narrows it to nothing, which is what happened here.
-- ============================================================================

-- The capability vocabulary is a closed list every member may read. It is
-- SELECT only for everyone: the rows are seeded by 0076 and a new capability
-- means new enforcement, which is a migration and not a form.
grant select on permission_capabilities to authenticated;

-- Roles and the matrix. DELETE is granted on org_roles because an admin may
-- remove a role they invented; 0076's `del` policy allows it only when the role
-- is not builtin, and a trigger refuses a builtin even then.
grant select, insert, update, delete on org_roles        to authenticated;
grant select, insert, update, delete on role_permissions to authenticated;

-- ----------------------------------------------------------------------------
-- No routines are created here, so `karant_lock_down_routines()` has nothing to
-- do — but `npm run db-checks` check 7 looks for the call, and a migration that
-- quietly omits it teaches the next reader that it is optional.
-- ----------------------------------------------------------------------------
select karant_lock_down_routines();
