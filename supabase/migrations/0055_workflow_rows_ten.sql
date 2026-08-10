/*
  =============================================================================
  0055 — THE PRODUCTION LINES GO FROM SIX TO TEN
  =============================================================================

  `runs.workflow_row` has carried six values since `0001`:

    code_review · documentation · requirement_discovery
    bug_fixing  · feature_development · incident_response

  Those six are not an arbitrary list. They are the SOFTWARE subset of a model
  the team had already drawn — eleven universal cognitive functions, ten
  workflow types — and `runs.current_function`'s `check … between 1 and 11` is
  the other half of the same drawing. The model was on a wall before it was in
  this schema; `src/lib/factory/v2-model.ts` is the first time all of it has
  been written down here.

  This adds the four that were left out because they are not software work:

    project_coordination · customer_support · accounting_finance
    sales_deal_closing

  -----------------------------------------------------------------------------
  THIS EDITS AN 0001-ERA CONSTRAINT, WHICH CLAUDE.md SAYS TO RAISE FIRST
  -----------------------------------------------------------------------------

  It was raised, and authorised on 2026-08-07: "lets do all 10 lines". Recording
  that here rather than in a commit message, because the next person to read
  this constraint will be reading the file and not the history.

  What is NOT changed, deliberately:

    · the six existing values, all of which stay valid, so no row is orphaned
      and no backfill is needed
    · `current_function`'s 1–11 range, which was always the full model
    · `run_gates.stage`'s 1–8 range. A V2 run's three decision points land on
      gates that already exist — Requirements & scope inside gate 2 Review,
      Design & trade-offs inside gate 3 Prebuild, Release readiness AT gate 6
      Release. V2 is the Factory with fewer MANDATORY gates, not a second gate
      system, so nothing here needs a new stage.

  -----------------------------------------------------------------------------
  THE COPY IN TYPESCRIPT
  -----------------------------------------------------------------------------

  `WORKFLOW_ROWS` in `src/lib/factory/config.ts` mirrors this list, and that
  file's own header says a copy drifts. It is updated in the same change, and
  `db-checks` now compares the two against the LIVE constraint rather than
  trusting that somebody remembered.
*/

alter table runs drop constraint if exists runs_workflow_row_check;

alter table runs
  add constraint runs_workflow_row_check
  check (workflow_row in (
    /* the original six — software delivery */
    'code_review',
    'documentation',
    'requirement_discovery',
    'bug_fixing',
    'feature_development',
    'incident_response',
    /* the four the model always had, and the schema did not */
    'project_coordination',
    'customer_support',
    'accounting_finance',
    'sales_deal_closing'
  ));

comment on column runs.workflow_row is
  'Which production line. Ten values since 0055 — the six software lines from '
  '0001 plus four non-software ones. Mirrors WORKFLOW_ROWS in '
  'src/lib/factory/config.ts; db-checks compares the two.';

/*
  No routine is created here, so 0011's ritual is not strictly required — but it
  costs one statement and cannot be wrong, and a migration that skips it because
  "this one has no functions" is the migration somebody later adds a function to.
*/
select karant_lock_down_routines();
