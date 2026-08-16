/*
  =============================================================================
  0057 — A RUN REMEMBERS WHETHER IT WAS ASKED FOR A CLAUDE.md
  =============================================================================

  Factory V2's chooser offers a checkbox beside the model picker: produce a
  `CLAUDE.md` at the root of the generated repository. It is offered only when
  the model running the line is a Claude model, because that file is Claude
  Code's instruction file and writing one for a repository nobody will open
  with Claude Code is clutter with a confident name.

  -----------------------------------------------------------------------------
  WHY IT IS A COLUMN AND NOT SOMETHING THE BROWSER CARRIES
  -----------------------------------------------------------------------------

  The choice is made once, at Start, and consumed at station 8 — which may run
  five times, and may run after the tab that made the choice has been closed
  and the run picked back up from `/factory-v2/[runId]`. A resumed run rebuilds
  itself from `runs` and R2 and from nothing else, so a preference living in
  React state is a preference that silently becomes `false` the moment somebody
  navigates away. It would present as "the checkbox did nothing", intermittently.

  -----------------------------------------------------------------------------
  WHY A NAMED BOOLEAN AND NOT AN `options jsonb`
  -----------------------------------------------------------------------------

  A bag would hold this and the next three without a migration each. It would
  also be unconstrainable, untypeable and unqueryable: `options->>'claude'`
  spelled four ways across the codebase, with no CHECK able to say which
  spellings exist. `runs` already carries named columns for exactly this kind of
  per-run fact — `budget_usd`, `no_progress_iterations` — and the cost of a
  migration is the thing that keeps the list honest.

  -----------------------------------------------------------------------------
  NO COLUMN GRANT IS NEEDED HERE, AND THAT WAS CHECKED RATHER THAN ASSUMED
  -----------------------------------------------------------------------------

  0041 is the standing warning that table-level and column-level grants do not
  compose the way they look like they do. The question in that direction is
  whether a new column is reachable at all, so it was measured before this
  migration was written:

      select attname from pg_attribute
       where attrelid = 'public.runs'::regclass and attnum > 0 and attacl is not null;
      -> no rows

      select relacl from pg_class where oid = 'public.runs'::regclass;
      -> authenticated=arwm/postgres

  Every grant on `runs` is TABLE-level, so `authenticated` reaches this column
  the moment it exists, bounded by the same RLS policies as every other column.
  Had any column carried its own ACL, this migration would have needed an
  explicit grant and the column would otherwise have been invisible through
  PostgREST while `db push` reported success.

  Nothing here creates a routine, so `karant_lock_down_routines()` has nothing
  to do — 0011's rule is about new functions carrying PUBLIC EXECUTE.
*/

alter table runs
  add column if not exists wants_claude_md boolean not null default false;

comment on column runs.wants_claude_md is
  'Factory V2: the person asked for a CLAUDE.md at the root of the generated '
  'repository. Offered only for Claude models. Read by the Execute station, '
  'which may run several times and may run after a resume — which is why this '
  'is on the row rather than in the browser.';
