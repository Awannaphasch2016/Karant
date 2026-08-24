/*
  =============================================================================
  0073 — THE PERSON NAMES THE CHAIN'S OUTPUT, TOO
  =============================================================================

  0058 gave a Factory V2 RUN an `output_name`: the folder a person asked their
  repository to come out under, and the archive filename. A chain never had one.

  That did not matter while a chain produced nothing of its own. It does now:
  the log tier puts a per-line summary inside each line's folder and a
  whole-chain summary beside them, and every one of those files is named after
  something. Without a column the name has to be derived — from the project, or
  the date, or the first line — and a derived name is exactly what 0058 refused
  to store, for a reason repeated below because it applies again here.

  -----------------------------------------------------------------------------
  NULL MEANS NOBODY CHOSE, AND THAT IS A FACT WORTH KEEPING
  -----------------------------------------------------------------------------

  0058's comment: "a derived value frozen at INSERT cannot be told apart from a
  chosen one." Writing a fallback in as a column default would make every chain
  look named, and a later change to how the fallback is derived would leave old
  rows carrying a name nobody picked and nothing can explain.

  So NULL is allowed and means what it says. The fallback is computed where the
  file is written, not stored here.

  -----------------------------------------------------------------------------
  THE CHECK IS 0058's, CHARACTER FOR CHARACTER
  -----------------------------------------------------------------------------

  Same length, same character class, same `..` refusal. Deliberately a copy
  rather than a shared domain: this value becomes a path segment in an archive,
  and CLAUDE.md's rule is that a rule tightened on the input side must not break
  names derived from data stored before it. Two tables that can drift apart are
  worse than two constraints that are identical today and reviewed together.

  A name that fails this is REFUSED, not repaired. A person typed it — they can
  be told which character to remove. `toSafeStem()` exists for the derived case
  where nobody is at a keyboard, and it must not be reached for here.

  -----------------------------------------------------------------------------
  NO GRANT CHANGES
  -----------------------------------------------------------------------------

  `run_chains` already carries `insert` and `update` for `authenticated` from
  0065, and RLS cannot restrict columns — so this column is writable by exactly
  whoever could already write the row. That is stated rather than assumed
  because 0071 claimed write access existed and, measured, nothing could write
  it at all.
  =============================================================================
*/

alter table run_chains
  add column if not exists output_name text;

alter table run_chains
  drop constraint if exists run_chains_output_name_check;

alter table run_chains
  add constraint run_chains_output_name_check check (
    output_name is null
    or (
      length(output_name) between 1 and 60
      and output_name ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$'
      and output_name !~ '\.\.'
    )
  );

comment on column run_chains.output_name is
  'The name a person gave this chain''s output. Used for the per-line summary '
  'inside each line''s folder and for the whole-chain summary beside them. '
  'NULL means nobody chose; the fallback is derived where the file is written, '
  'never stored here — see 0058 for why a frozen derived value is worse than a '
  'null.';

/*
  No routine is created, so `karant_lock_down_routines()` has nothing to do.
  Named rather than silent: CLAUDE.md requires the call at the end of any
  migration that creates one, and "there isn't one" is the only reason it is
  absent.
*/
