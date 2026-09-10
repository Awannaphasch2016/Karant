-- =============================================================================
-- 0063 — THE CLEARANCE LADDER REACHES `clients`
-- =============================================================================
--
-- 0003 built the five-role ladder and applied it to `projects`, `documents`,
-- `chunks`, `decisions`, `runs`, `run_events`, `asks`, `usage_ledger` and
-- `project_members`.
--
-- IT NEVER APPLIED IT TO `clients`, AND `clients` IS THE PARENT OF ALL OF THEM.
--
-- 0001 line 705 is still the live DELETE policy:
--
--   create policy del on clients for delete to authenticated
--     using (is_org_member(org_id));
--
-- Bare org membership. No clearance test. 0008 and 0012 re-granted all four
-- verbs to `authenticated`, so the grant is there too.
--
-- -----------------------------------------------------------------------------
-- MEASURED, NOT REASONED. 2026-08-19, against karant-stage.
-- -----------------------------------------------------------------------------
--
-- A JUNIOR — role_rank 10, `visible_project_ids()` EMPTY, unable to SELECT a
-- single project — deleted a client row and took the project with it:
--
--   authenticated grants on clients : DELETE, INSERT, SELECT, UPDATE
--   junior: visible_projects=0  clearance=10
--   client rows deleted by the junior : 1
--   projects before -> after          : 1 -> 0
--
-- The cascade from one `delete from clients` is the whole knowledge layer for
-- that customer:
--
--   clients -> projects -> documents -> chunks
--                       -> runs -> run_events, run_gates, run_requirements,
--                                  run_tests, workflow_artifacts, run_attachments
--                       -> asks, decisions, test_cases, traceability, risks,
--                          defects, sla_terms, cost_lines, payment_milestones,
--                          spend_caps, project_members, corrections
--
-- On the stage database at the time of measurement that was 3 clients, 5
-- projects, 57 documents, 3,124 chunks and 46 runs. There is no soft delete
-- anywhere in that graph.
--
-- CLAUDE.md says security is in the database and not the UI: "Build every page
-- as though the route check did not exist." Here there was no route to check —
-- the app has no interface for deleting a client at all, which is exactly why
-- this went unnoticed. The only protection a hand-written PostgREST call ever
-- met was the policy, and the policy asked only whether you were a member.
--
-- -----------------------------------------------------------------------------
-- WHY THESE NUMBERS
-- -----------------------------------------------------------------------------
--
-- They are `projects`' numbers (0003), because `clients` is its parent and a
-- parent must be at least as hard to destroy as its children:
--
--   insert  >= 30  manager+   — the same bar `insert on projects` sets
--   update  >= 30  manager+   — the same bar `update on projects` sets
--   delete  >= 40  admin+     — the same bar `delete on projects` sets
--
-- DELETE IS 40 AND NOT 50, DELIBERATELY. An admin can already delete every
-- project in the org one at a time at >= 40, so setting the client higher would
-- block a shortcut to a destruction that is reachable anyway, while leaving an
-- admin unable to remove a customer they can already empty. It would be
-- ceremony, not a control.
--
-- SELECT IS LEFT ALONE, and that is a decision rather than an oversight. A
-- client is a name on a list: `projects/page.tsx` reads every client in the org
-- to populate the picker, and `projects/[id]/page.tsx` resolves one by id.
-- Narrowing SELECT would break both for anyone below manager, and the finding
-- here is about destruction, not disclosure.
--
-- -----------------------------------------------------------------------------
-- NOTHING IN THE APPLICATION BREAKS. CHECKED BEFORE WRITING THIS.
-- -----------------------------------------------------------------------------
--
-- `grep 'from("clients")'` across src/ returns three call sites: two SELECTs,
-- and ONE insert in `projects/actions.ts` inside `createProject`. That action's
-- own comment already records the alignment:
--
--   "No clearance check here on purpose. `insert on projects` requires
--    karant_clearance(org_id) >= 30"
--
-- So the flow already needed manager to succeed; the client insert was simply
-- looser than the step that follows it. It also already handles an RLS refusal
-- and reports `act.project.noClientPermission`, so a caller below the bar gets a
-- sentence rather than a crash.
--
-- There is NO update and NO delete of a client anywhere in src/. Tightening
-- those two removes capability from nothing that exists.
-- =============================================================================

drop policy if exists ins on clients;
drop policy if exists upd on clients;
drop policy if exists del on clients;

create policy ins on clients for insert to authenticated
  with check (is_org_member(org_id) and karant_clearance(org_id) >= 30);

create policy upd on clients for update to authenticated
  using      (is_org_member(org_id) and karant_clearance(org_id) >= 30)
  with check (is_org_member(org_id) and karant_clearance(org_id) >= 30);

create policy del on clients for delete to authenticated
  using (is_org_member(org_id) and karant_clearance(org_id) >= 40);

/*
  The agent cage, which `clients` also never had.

  0001 gave one to runs, run_events, documents and the rest. `clients` was
  missed in the same sweep that missed the clearance ladder, so a caged agent —
  whose whole purpose is to be narrower than the user it borrows authority from
  — could until now delete a client outright.

  RESTRICTIVE, so it can only ever subtract. Nothing anywhere grants a right
  because is_agent() is true; a forged claim costs its forger access and buys
  none. 0010's pattern.
*/
drop policy if exists clients_not_agent on clients;
create policy clients_not_agent on clients
  as restrictive for all to authenticated
  using (not is_agent()) with check (not is_agent());

comment on table clients is
  'A customer of the org. DESTROYING ONE CASCADES TO EVERY PROJECT, DOCUMENT, '
  'CHUNK AND RUN BENEATH IT — see 0063, which added the clearance ladder 0003 '
  'never applied here. Delete is admin+; there is no soft delete and no undo.';
