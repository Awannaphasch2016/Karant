/*
  The ten production lines, authored in the DSL builder. Transcribed from
  src/lib/factory/v2-model.ts and held to it by `npm run dsl-parity-checks`
  (deep equality, all ten lines, order included) — ADR-0005's bar.

  Judgment shapes are declared only where a surface has actually been designed
  (feature_development, by the #71 showcase). Absent means "not yet decided",
  which is a different fact from any default — the same absent-vs-zero rule
  the factory's stations learned the hard way.
*/

import { line } from "./core.ts";

export const DSL_LINES = [
  line("bug_fixing", {
    stations: ["trigger", "perceive", "reconstruct", "evaluate", "plan", "execute", "verify", "confirm", "continue"],
    decisions: [
      { id: "root_cause_unclear", at: "evaluate" },
      { id: "fix_approach_uncertain", at: "plan" },
      { id: "risky_change_approval", at: "confirm" },
    ],
    inFactory: true,
  }),
  line("feature_development", {
    stations: ["trigger", "perceive", "interpret", "reconstruct", "evaluate", "decide", "plan", "execute", "verify", "confirm", "continue"],
    decisions: [
      { id: "requirements_scope", at: "interpret", surface: "threshold" },
      { id: "design_tradeoffs", at: "decide", surface: "comparison" },
      { id: "release_readiness", at: "confirm", surface: "approval" },
    ],
    inFactory: true,
  }),
  line("code_review", {
    /* verify with no execute — real, so "verify implies execute" is not a rule. */
    stations: ["trigger", "reconstruct", "evaluate", "verify", "confirm", "continue"],
    decisions: [
      { id: "risk_impact_judgment", at: "evaluate" },
      { id: "approval_rejection", at: "confirm" },
    ],
    inFactory: true,
  }),
  line("incident_response", {
    stations: ["trigger", "perceive", "reconstruct", "evaluate", "decide", "plan", "execute", "verify", "confirm", "continue"],
    decisions: [
      { id: "severity_priority", at: "evaluate" },
      { id: "mitigation_strategy", at: "decide" },
      { id: "communication_closure", at: "confirm" },
    ],
    inFactory: true,
  }),
  line("requirement_discovery", {
    stations: ["trigger", "perceive", "interpret", "reconstruct", "evaluate", "decide", "continue"],
    decisions: [
      { id: "need_validation", at: "interpret" },
      { id: "solution_approach", at: "decide" },
      /* Two decisions at ONE station — real, so uniqueness of `at` is not a rule. */
      { id: "what_not_to_build", at: "decide" },
    ],
    inFactory: true,
  }),
  line("documentation", {
    /* The one line that does not start at trigger. */
    stations: ["perceive", "interpret", "reconstruct", "plan", "execute", "verify", "confirm", "continue"],
    decisions: [
      { id: "audience_scope", at: "interpret" },
      { id: "accuracy_completeness", at: "verify" },
      { id: "publish_update_decision", at: "confirm" },
    ],
    inFactory: true,
  }),
  line("project_coordination", {
    stations: ["trigger", "reconstruct", "evaluate", "decide", "plan", "verify", "confirm", "continue"],
    decisions: [
      { id: "priorities_resources", at: "evaluate" },
      { id: "risk_dependency", at: "decide" },
      { id: "scope_timeline_changes", at: "confirm" },
    ],
    inFactory: false,
  }),
  line("customer_support", {
    stations: ["trigger", "perceive", "interpret", "reconstruct", "evaluate", "decide", "execute", "verify", "confirm", "continue"],
    decisions: [
      { id: "escalate_or_resolve", at: "decide" },
      { id: "compensation_decisions", at: "decide" },
      { id: "sensitive_case_handling", at: "confirm" },
    ],
    inFactory: false,
  }),
  line("accounting_finance", {
    stations: ["trigger", "perceive", "interpret", "reconstruct", "evaluate", "decide", "execute", "verify", "confirm", "continue"],
    decisions: [
      { id: "exception_handling", at: "evaluate" },
      { id: "policy_compliance", at: "decide" },
      { id: "approve_reports", at: "confirm" },
    ],
    inFactory: false,
  }),
  line("sales_deal_closing", {
    stations: ["trigger", "perceive", "interpret", "reconstruct", "evaluate", "decide", "plan", "execute", "verify", "confirm", "continue"],
    decisions: [
      { id: "qualification_judgment", at: "evaluate" },
      { id: "pricing_terms_approval", at: "decide" },
      { id: "close_or_walk_away", at: "confirm" },
    ],
    inFactory: false,
  }),
];

export const FEATURE_DEVELOPMENT = DSL_LINES[1];
