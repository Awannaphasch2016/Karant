/*
  =============================================================================
  0060 — THE DECISION-POINT VOCABULARY, WRITTEN DOWN AND ENFORCED
  =============================================================================

  `asks.decision_point` and `decisions.decision_point` have existed since 0001,
  described there as

      -- The closed 17-value vocabulary from the workflow/decision-point table.

  and there was no CHECK, no such table, and nothing anywhere in the repository
  listing the values. `docs/spec/FACTORY.md` flagged it rather than inventing one:
  "someone needs to either write it down or drop the reference."

  -----------------------------------------------------------------------------
  IT IS NOT SEVENTEEN. IT IS TWENTY-NINE, AND THE SOURCE IS THE INFOGRAPHIC
  -----------------------------------------------------------------------------

  Counted 2026-08-09 from the model this product is built on — the Grand Unified
  Human Work Model, the customer's own document — and independently from
  `src/lib/factory/v2-model.ts`, which encodes it. Both give TWENTY-NINE, and
  they agree value for value.

  So `0001`'s comment is wrong. It is left where it is because the migration has
  been applied and rewriting applied history is worse than a comment that
  disagrees with a constraint sitting one file away — but the correction is
  here, on the column, where anybody reading the live schema will meet it.

  -----------------------------------------------------------------------------
  THE VALUE IS `line.decision`, NOT A BARE DECISION
  -----------------------------------------------------------------------------

  `supabase/seed.sql` has always written `feature_development.design_tradeoffs`
  and `requirement_discovery.need_validation`, and that compound form is the
  correct one for the reason `find_precedent` exists: it keys on
  `decision_point` to answer "have we decided this before?", and "approval /
  rejection on a code review" is not the same question as an approval anywhere
  else. A bare `approval_rejection` would match precedents across lines that
  have nothing to do with each other.

  Each decision belongs to exactly ONE line in the model, so the compound form
  adds no ambiguity and no cross product: twenty-nine values, listed below in
  the model's own order.

  -----------------------------------------------------------------------------
  NULLABLE, AND THAT IS NOT A GAP
  -----------------------------------------------------------------------------

  `karant_raise_loop_ask` (0056) leaves it null on purpose: a stalled Execute
  loop is not one of the twenty-nine decisions a person makes on a production
  line, and picking the nearest one would be inventing a classification to
  satisfy a column. Null means "no decision point applies", which is a fact.

  `scripts/guards.mjs` keeps this list and `v2-model.ts` in step, the same way
  `0055` and `WORKFLOW_ROWS` are kept in step — a CHECK and a TypeScript
  constant holding one vocabulary is two places, and two places drift.

  Nothing here creates a routine, so 0011's lock-down rule has nothing to do.
*/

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
  'The closed vocabulary from the Grand Unified Human Work Model, as '
  '`<production line>.<decision>`. TWENTY-NINE values, not the seventeen 0001''s '
  'comment claims — counted from the source model and from v2-model.ts, which '
  'agree. Compound because find_precedent keys on it: an approval on a code '
  'review is not the same question as an approval anywhere else. NULL means no '
  'decision point applies, which is a fact and not a gap.';

comment on column decisions.decision_point is
  'The same vocabulary as asks.decision_point, and the key find_precedent '
  'matches on. See that column''s comment and 0060''s header.';
