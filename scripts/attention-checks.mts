/**
 * Attention — the pure rule that decides whether a workflow is waiting on a
 * person, and why. `attentionOf` imports only the model, so every case here
 * is asked directly with no database and no vendor.
 *
 * Run: npm run attention-checks
 */
import { attentionOf, groupByState, decisionAt, loadOrgWorkflows, STATE_LABEL_KEY, REASON_LABEL_KEY, type WorkflowSummary } from "../src/lib/workflow/attention.ts";
import { readFileSync } from "node:fs";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};
const j = (v: unknown) => JSON.stringify(v);

const base = {
  status: "running", pendingAskOpen: false, machine: "software" as const,
  workflowRow: "feature_development", station: 3, recordedDecisionPoints: [] as string[], latestGateStage: null,
};

console.log("\nTerminal states\n");
for (const status of ["done"]) {
  const r = attentionOf({ ...base, status, pendingAskOpen: true });
  check(`status=${status} is completed even with an open ask`, r.state === "completed" && r.waitingReason === null, j(r));
}
for (const status of ["failed", "abandoned"]) {
  const r = attentionOf({ ...base, status, pendingAskOpen: true });
  check(`status=${status} is stopped even with an open ask`, r.state === "stopped" && r.waitingReason === null, j(r));
}
check("an unknown status is stopped, not invented", attentionOf({ ...base, status: "made_up" }).state === "stopped");

console.log("\nOpen ask wins on both machines\n");
for (const machine of ["software", "documents"] as const) {
  for (const status of ["queued", "running", "blocked_ask"]) {
    const r = attentionOf({ ...base, machine, status, pendingAskOpen: true, latestGateStage: 8, recordedDecisionPoints: ["feature_development.requirements_scope"] });
    check(`${machine}/${status} with open ask → waiting/ask`, r.state === "waiting" && r.waitingReason === "ask" && r.decisionPoint === null, j(r));
  }
}

console.log("\nSoftware machine — decisions\n");
{
  const r = attentionOf(base);
  check("feature_development at station 3 (interpret) with nothing recorded → waiting/decision",
    r.state === "waiting" && r.waitingReason === "decision" && r.decisionPoint === "feature_development.requirements_scope", j(r));
  const q = attentionOf({ ...base, recordedDecisionPoints: ["feature_development.requirements_scope"] });
  check("qualified form recorded → in_progress", q.state === "in_progress" && q.decisionPoint === null, j(q));
  const b = attentionOf({ ...base, recordedDecisionPoints: ["requirements_scope"] });
  check("BARE form recorded (what v2-run.ts writes today) → in_progress", b.state === "in_progress", j(b));
  const o = attentionOf({ ...base, recordedDecisionPoints: ["feature_development.design_tradeoffs"] });
  check("a different decision recorded does not clear this station", o.state === "waiting" && o.decisionPoint === "feature_development.requirements_scope", j(o));
  const other = attentionOf({ ...base, recordedDecisionPoints: ["bug_fixing.requirements_scope"] });
  check("same decision id on another line does not count", other.state === "waiting", j(other));
  const s4 = attentionOf({ ...base, station: 4 });
  check("station 4 (reconstruct) carries no decision → in_progress", s4.state === "in_progress" && s4.waitingReason === null, j(s4));
  const s8 = attentionOf({ ...base, station: 8 });
  check("station 8 (execute) carries no decision → in_progress", s8.state === "in_progress", j(s8));
  const nul = attentionOf({ ...base, station: null });
  check("station null → in_progress", nul.state === "in_progress", j(nul));
  const unk = attentionOf({ ...base, workflowRow: "not_a_line" });
  check("unknown line → in_progress, no decision invented", unk.state === "in_progress" && unk.decisionPoint === null, j(unk));
  const q2 = attentionOf({ ...base, status: "queued" });
  check("queued counts as live for the decision rule", q2.state === "waiting" && q2.waitingReason === "decision");
  const two = attentionOf({ ...base, workflowRow: "requirement_discovery", station: 6, recordedDecisionPoints: ["requirement_discovery.solution_approach"] });
  check("a station with TWO decisions is cleared by the first one found (documented limit)", two.state === "in_progress", j(two));
}
check("decisionAt bug_fixing/5 = bug_fixing.root_cause_unclear", decisionAt("bug_fixing", 5) === "bug_fixing.root_cause_unclear");
check("decisionAt bug_fixing/2 = null", decisionAt("bug_fixing", 2) === null);

console.log("\nDocuments machine — gates\n");
for (const stage of [1, 4, 7]) {
  const r = attentionOf({ ...base, machine: "documents", latestGateStage: stage, station: null });
  check(`gate ${stage} → waiting/gate`, r.state === "waiting" && r.waitingReason === "gate" && r.decisionPoint === null, j(r));
}
{
  const r = attentionOf({ ...base, machine: "documents", latestGateStage: 8, station: null });
  check("gate 8 (the last) → in_progress", r.state === "in_progress" && r.waitingReason === null, j(r));
  const n = attentionOf({ ...base, machine: "documents", latestGateStage: null, station: null });
  check("no gate row reads as gate 1 → waiting/gate", n.state === "waiting" && n.waitingReason === "gate", j(n));
  const d = attentionOf({ ...base, machine: "documents", latestGateStage: 3, status: "done" });
  check("documents run done at gate 3 → completed", d.state === "completed");
  const ig = attentionOf({ ...base, machine: "documents", latestGateStage: 8, recordedDecisionPoints: [] });
  check("documents machine ignores the station decision rule", ig.state === "in_progress", j(ig));
}

console.log("\nGrouping and labels\n");
{
  const mk = (id: string, state: WorkflowSummary["state"], updatedAt: string): WorkflowSummary => ({
    runId: id, projectId: "p", orgId: "o", workflowRow: "bug_fixing", outputName: null, machine: "software",
    status: "running", state, waitingReason: null, decisionPoint: null, pendingAskId: null, station: 1, stage: null,
    lastEvent: null, startedAt: updatedAt, updatedAt, href: `/projects/p/workflows/${id}`,
  });
  const g = groupByState([mk("a", "waiting", "2026-01-01"), mk("b", "waiting", "2026-03-01"), mk("c", "completed", "2026-02-01")]);
  check("every state key present even when empty", Object.keys(g).sort().join() === "completed,in_progress,stopped,waiting", j(Object.keys(g)));
  check("groups sorted updatedAt desc", g.waiting.map((w) => w.runId).join() === "b,a");
  check("completed group holds c", g.completed.length === 1 && g.completed[0].runId === "c");
  check("stopped is empty", g.stopped.length === 0);

  const en = JSON.parse(readFileSync(new URL("../src/messages/en.json", import.meta.url), "utf8"));
  const th = JSON.parse(readFileSync(new URL("../src/messages/th.json", import.meta.url), "utf8"));
  const resolve = (d: Record<string, unknown>, key: string) => key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), d);
  for (const k of [...Object.values(STATE_LABEL_KEY), ...Object.values(REASON_LABEL_KEY)]) {
    check(`${k} resolves in en and th`, typeof resolve(en, k) === "string" && typeof resolve(th, k) === "string");
  }
}

console.log("\nloadOrgWorkflows — the pane's feed (#96)\n");
{
  /*
    The loader touches PostgREST, so this suite (pure, no database) asks the
    SOURCE what it does rather than running it — the same way the label checks
    above read the dictionaries. What must hold: it exists, it narrows to ONE
    org, it checks its error (the module's error policy: `[]` must never mean
    "nothing here"), and it does NOT filter by state — every state reaches
    `groupByState`, which is the whole difference from `loadOrgWaiting`.
  */
  check("loadOrgWorkflows is exported as a function", typeof loadOrgWorkflows === "function");
  const src = readFileSync(new URL("../src/lib/workflow/attention.ts", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("export async function loadOrgWorkflows"), src.indexOf("export async function loadOrgWaiting"));
  check("loadOrgWorkflows exists in the module source", body.length > 0);
  check("narrows to one org", body.includes('.eq("org_id", orgId)'));
  check("checks the PostgREST error (never [] on error)", body.includes('fail("runs", error)'));
  check("orders by last activity, newest first", body.includes('.order("last_event_at", { ascending: false })'));
  check("does NOT narrow by status — all states reach the fold", !body.includes('.in("status"'));
  check("does NOT filter the summaries by state", !body.includes(".filter((w) => w.state"));
  check("feeds the same summarise fold as the other loaders", body.includes("summarise(supabase,"));
}

console.log("");
if (failed) console.log("Failed:\n  " + problems.join("\n  ") + "\n");
summary({ name: "attention-checks", passed, failed });
