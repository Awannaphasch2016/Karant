-- =============================================================================
-- 0069 — which machine made this run
-- =============================================================================
--
-- `runs` has carried rows from TWO different factories since Factory V2 was
-- built, and has never said which. Checked 2026-08-20 against 0001 and every
-- migration after it: the only discriminator ever added was `chain_id` (0062),
-- and that answers a different question.
--
-- FACTORY.md §17 is blunt about what these are: V2 "is a SECOND machine, with
-- stops rather than gates, and the document did not know it existed until
-- 2026-08-09". Two machines, one table, no column naming them.
--
-- -----------------------------------------------------------------------------
-- HOW THE PRODUCT TELLS THEM APART TODAY, WHICH IS THE PROBLEM
-- -----------------------------------------------------------------------------
--
-- By whether `run_gates` rows exist. V2 refuses to write that table — the only
-- mention of it in `factory-v2/actions.ts` is a comment saying so — so a run
-- with gates came from the Factory and a run without came from V2.
--
-- That inference is correct and it is unusable:
--
--   · IT NEEDS A SIDE TABLE. Every page deciding which view to render, and
--     every list labelling a row, must join `run_gates` to find out what the
--     run already knows about itself.
--   · IT IS AMBIGUOUS AT THE START. A Factory run that has not passed gate 1
--     has no gate rows either, so a brand-new Factory run reads as V2 for as
--     long as it sits at the beginning — the exact moment somebody is watching.
--   · IT IS A DECISION WITH NO PROSE BEHIND IT, which CLAUDE.md names as its
--     own failure mode: "If you find another decision in a CHECK constraint
--     with no prose behind it, that is the same failure — write it down rather
--     than working around it." This one is worse: not even a CHECK.
--
-- The URL tree that prompted this cannot be built on the inference. A route
-- `/factory/:org/v2/:runId` has to refuse a Factory run and vice versa, and a
-- route that guesses will occasionally render the wrong machine's page for a
-- real run.
--
-- -----------------------------------------------------------------------------
-- THE BACKFILL IS A GUESS, AND IT IS RECORDED AS ONE
-- -----------------------------------------------------------------------------
--
-- Existing rows are classified by whether they have gates, because that is the
-- only evidence there is. It is right for every run that got past gate 1 and
-- for every V2 run; it misclassifies an abandoned Factory run that never opened
-- a gate as `v2`. Those are rows nobody will look at again, and the alternative
-- — leaving them NULL — pushes the same ambiguity into every reader forever.
--
-- The default for NEW rows is `factory`, matching 0001's shape, and each writer
-- sets it explicitly. A default that silently applied to V2 would rebuild this
-- problem the first time somebody forgot.
-- =============================================================================

alter table runs
  add column if not exists engine text not null default 'factory';

alter table runs
  drop constraint if exists runs_engine_known;
alter table runs
  add constraint runs_engine_known check (engine in ('factory', 'v2'));

comment on column runs.engine is
  'Which machine produced this run: ''factory'' is the eight-gate Software '
  'Factory, ''v2'' is Factory V2''s eleven stations — FACTORY.md §17, a SECOND '
  'machine with stops rather than gates. Until 0069 the two were told apart by '
  'whether run_gates rows existed, which is correct but needs a side table and '
  'is AMBIGUOUS for a Factory run that has not yet opened gate 1. A chained run '
  'is ''v2'' and also carries chain_id; the two columns answer different '
  'questions and neither implies the other.';

-- -----------------------------------------------------------------------------
-- backfill
-- -----------------------------------------------------------------------------
-- Only rows that predate the column. Written as one statement so a partially
-- applied migration cannot leave the table half-classified.
update runs r
   set engine = 'v2'
 where not exists (select 1 from run_gates g where g.run_id = r.id);

-- -----------------------------------------------------------------------------
-- reading it
-- -----------------------------------------------------------------------------
-- No new grant and no new policy. `engine` is a column on a table that already
-- has both, and a table-level GRANT covers columns added later — the mechanism
-- 0041 records from the other direction, where a column-level REVOKE could not
-- subtract from a table-level GRANT and a live credential stayed readable.
--
-- No index. Every query that will filter on this already filters on `org_id`
-- and reads a handful of rows; an index chosen before a query exists is a guess
-- with a write cost.
--
-- No routine is created, so `karant_lock_down_routines()` has nothing to do.
