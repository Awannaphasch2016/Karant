-- ============================================================================
-- 0081 — the nine ISO documents become their own line
--
-- Asked for 2026-09-14: `documentation` back to producing whatever documents a
-- request asks for, and the nine ISO delivery documents on a separate line,
-- `iso_documents`, that can sit anywhere in a chain — before requirement
-- discovery, or after feature development or code review.
--
-- Until now the ISO set rode on `documentation`: a prefill button on
-- /chains/new wrote the nine phase names into the request, and a checker read
-- them back out of the brief. One line, two jobs, and a chain wanting both a
-- user guide and the ISO set had to fit them into one box.
--
-- ----------------------------------------------------------------------------
-- WHAT THIS MIGRATION CHANGES, AND WHY ALL THREE TOGETHER
-- ----------------------------------------------------------------------------
--
-- A production line is written down in three places in the database, and they
-- must agree with each other and with `WORKFLOW_TYPES` in v2-model.ts:
--
--   runs_workflow_row_check        which lines a run may be   (0001, 0055)
--   karant_workflow_rows()          which lines a chain may plan (0065)
--   asks/decisions_decision_point_check  `<line>.<decision>` (0060)
--
-- 0065's header records what happens when one is widened and not the others: a
-- plan stores clean and then every run it tries to create is refused, one layer
-- further in. So all three are re-issued here, in one migration, and
-- `npm run guards` resolves the LATEST migration defining each and compares all
-- three with the model — which is why this re-issues rather than edits 0055,
-- 0060 or 0065.
--
-- `iso_documents` has documentation's stations and its three stops — the
-- person who asked for the line chose that — so its decision points reuse the
-- same three decision ids under the new line's name.
--
-- Nothing here touches an existing row. Every run and chain that says
-- `documentation` still says it, and still passes all three checks.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1 — which lines a run may be
-- ----------------------------------------------------------------------------
alter table runs drop constraint if exists runs_workflow_row_check;

alter table runs
  add constraint runs_workflow_row_check
  check (workflow_row in (
    'code_review',
    'documentation',
    'iso_documents',
    'requirement_discovery',
    'bug_fixing',
    'feature_development',
    'incident_response',
    'project_coordination',
    'customer_support',
    'accounting_finance',
    'sales_deal_closing'
  ));

comment on column runs.workflow_row is
  'Which production line. Eleven values since 0081 — the six software lines from '
  '0001, four non-software ones from 0055, and iso_documents. Mirrors '
  'WORKFLOW_ROWS in src/lib/factory/config.ts; db-checks compares the two.';


-- ----------------------------------------------------------------------------
-- 2 — which lines a chain may plan
-- ----------------------------------------------------------------------------
create or replace function karant_workflow_rows()
returns text[] language sql immutable as $$
  select array[
    'code_review','documentation','iso_documents','requirement_discovery',
    'bug_fixing','feature_development','incident_response','project_coordination',
    'customer_support','accounting_finance','sales_deal_closing'
  ]::text[]
$$;

comment on function karant_workflow_rows() is
  'The eleven production lines, as an array a CHECK can use. Must agree with '
  'runs_workflow_row_check and WORKFLOW_TYPES in v2-model.ts — guards fails the '
  'build on drift, which is 0060''s pattern.';


-- ----------------------------------------------------------------------------
-- 3 — the decision points
-- ----------------------------------------------------------------------------
alter table asks      drop constraint if exists asks_decision_point_check;
alter table decisions drop constraint if exists decisions_decision_point_check;

alter table asks add constraint asks_decision_point_check check (
  decision_point is null or decision_point in (
    'bug_fixing.root_cause_unclear',
    'bug_fixing.fix_approach_uncertain',
    'bug_fixing.risky_change_approval',
    'feature_development.requirements_scope',
    'feature_development.design_tradeoffs',
    'feature_development.release_readiness',
    'code_review.risk_impact_judgment',
    'code_review.approval_rejection',
    'incident_response.severity_priority',
    'incident_response.mitigation_strategy',
    'incident_response.communication_closure',
    'requirement_discovery.need_validation',
    'requirement_discovery.solution_approach',
    'requirement_discovery.what_not_to_build',
    'documentation.audience_scope',
    'documentation.accuracy_completeness',
    'documentation.publish_update_decision',
    'iso_documents.audience_scope',
    'iso_documents.accuracy_completeness',
    'iso_documents.publish_update_decision',
    'project_coordination.priorities_resources',
    'project_coordination.risk_dependency',
    'project_coordination.scope_timeline_changes',
    'customer_support.escalate_or_resolve',
    'customer_support.compensation_decisions',
    'customer_support.sensitive_case_handling',
    'accounting_finance.exception_handling',
    'accounting_finance.policy_compliance',
    'accounting_finance.approve_reports',
    'sales_deal_closing.qualification_judgment',
    'sales_deal_closing.pricing_terms_approval',
    'sales_deal_closing.close_or_walk_away'
  )
);

alter table decisions add constraint decisions_decision_point_check check (
  decision_point is null or decision_point in (
    'bug_fixing.root_cause_unclear',
    'bug_fixing.fix_approach_uncertain',
    'bug_fixing.risky_change_approval',
    'feature_development.requirements_scope',
    'feature_development.design_tradeoffs',
    'feature_development.release_readiness',
    'code_review.risk_impact_judgment',
    'code_review.approval_rejection',
    'incident_response.severity_priority',
    'incident_response.mitigation_strategy',
    'incident_response.communication_closure',
    'requirement_discovery.need_validation',
    'requirement_discovery.solution_approach',
    'requirement_discovery.what_not_to_build',
    'documentation.audience_scope',
    'documentation.accuracy_completeness',
    'documentation.publish_update_decision',
    'iso_documents.audience_scope',
    'iso_documents.accuracy_completeness',
    'iso_documents.publish_update_decision',
    'project_coordination.priorities_resources',
    'project_coordination.risk_dependency',
    'project_coordination.scope_timeline_changes',
    'customer_support.escalate_or_resolve',
    'customer_support.compensation_decisions',
    'customer_support.sensitive_case_handling',
    'accounting_finance.exception_handling',
    'accounting_finance.policy_compliance',
    'accounting_finance.approve_reports',
    'sales_deal_closing.qualification_judgment',
    'sales_deal_closing.pricing_terms_approval',
    'sales_deal_closing.close_or_walk_away'
  )
);

comment on column asks.decision_point is
  'The closed vocabulary as `<production line>.<decision>`. THIRTY-TWO values '
  'since 0081 — 0060''s twenty-nine plus iso_documents'' three. Mirrors '
  'WORKFLOW_TYPES in v2-model.ts; guards compares the two.';

select karant_lock_down_routines();
