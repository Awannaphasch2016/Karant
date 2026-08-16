/*
  0044 — `is_agent()` gets its own search_path. Raised in 0043, decided here.

  ---------------------------------------------------------------------------
  CHANGING A FUNCTION 0001 DEFINES, DELIBERATELY
  ---------------------------------------------------------------------------

  CLAUDE.md says a task that appears to require changing 0001–0038 should stop
  and be raised. This was raised in 0043's header and decided on 2026-08-06, so
  the change is made here — in a new migration, leaving 0001 as the record of
  what was originally shipped.

  `is_agent()` is referenced 66 times across 25 migrations, in the RESTRICTIVE
  policies that hold the agent cage. Nothing about its BEHAVIOUR changes: same
  signature, same return type, same body. `create or replace` keeps the OID, so
  every policy that references it continues to reference the same function.

  ---------------------------------------------------------------------------
  WHAT THIS FIXES
  ---------------------------------------------------------------------------

  Postgres inlines a simple `LANGUAGE sql` function, and an INLINED BODY IS
  PARSED IN THE CALLER'S SEARCH_PATH. `is_agent()`'s body calls
  `karant_claims()` unqualified, so calling it from a `search_path = ''`
  function died with:

      ERROR 42883: function karant_claims() does not exist
        SQL function "is_agent" during inlining

  — an error that names the wrong thing entirely, and which 0043 worked around
  by giving the CALLER a search_path. That fixes one caller. This fixes the
  function, so the next `search_path = ''` definer to reach for the cage does
  not rediscover it.

  A function carrying a SET clause is never inlined, which is precisely why the
  other helpers in this schema were unaffected — `can_manage_permissions`,
  `karant_clearance` and `is_org_member` all carry one already. This joins them.

  ---------------------------------------------------------------------------
  THE COST, MEASURED RATHER THAN ASSUMED
  ---------------------------------------------------------------------------

  Losing inlining is a real change to every query the product makes, because
  `is_agent()` sits in a RESTRICTIVE policy on nearly every table. 0003 says of
  a neighbouring function: "PERFORMANCE NOTE — measure this, do not assume it."

  Measured on karant-stage, 12 runs each, as an authenticated user, median:

                        inlinable      with SET clause
      count chunks        417.9 ms         440.5 ms   (+22.6, +5.4%)
      count documents     254.4 ms         261.6 ms   (+7.2,  +2.8%)
      list projects       252.9 ms         258.0 ms   (+5.1,  +2.0%)

  Between 2% and 5.4%, reproducible — the minimums track the medians within
  3 ms across all twelve runs, so this is a real cost and not noise.

  Two things make it affordable. `is_agent()` takes no arguments and is STABLE,
  so the planner evaluates it once per query rather than once per row; and about
  250 ms of every figure above is the round trip to a remote pooled database,
  so the server-side share of the regression is a smaller absolute number than
  it looks. It is still a cost, on every RLS-filtered read in the product, and
  it is recorded here rather than discovered later by someone profiling.

  What it buys: the next `search_path = ''` definer function to reach for the
  cage works, instead of failing with `function karant_claims() does not exist`
  — an error naming a function nobody wrote a line about. 0042 lost an
  afternoon to exactly that.

  `karant_claims()` deliberately does NOT get a SET clause. It is called from
  inside `is_agent()`, which now has one, so its body resolves under that path;
  and it reads only `current_setting`, a `pg_catalog` builtin that is in scope
  regardless. Adding one there would cost a second un-inlinable call for no gain.
*/

create or replace function is_agent()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(karant_claims() ->> 'run_id', '') <> '';
$$;

/*
  0001 granted nothing on this explicitly and `karant_lock_down_routines()` has
  re-granted it to `authenticated` on every migration since. Running it again
  keeps that true after the replace, which resets the ACL.
*/
select karant_lock_down_routines();
