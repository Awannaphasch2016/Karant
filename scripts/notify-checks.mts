/**
 * The Slack NOTIFY projection — pure, so these checks drive it under plain Node.
 *
 * Slack is a UI over Karant's own event log (#46). Nothing here reaches Slack:
 * the projection is pure, the poster is stubbed, and the "real" poster is only
 * asked to REFUSE — which it must do without opening the network. The three
 * things asserted are exactly the three the task names:
 *
 *   1. the projection produces the right payload for each attention-change kind,
 *      reusing `attentionOf`'s "waiting on you" and rendering through the REAL
 *      dictionary so the message a person would read is the thing checked;
 *   2. the poster refuses-and-reports with no token — and reaches no network;
 *   3. a Slack reply maps to an `asks` write through the one door (stubbed ctx).
 *
 * The LAST check is a CANARY: it feeds the diff a run that is waiting in BOTH
 * snapshots and asserts NO ping is produced, proving the transition rule — not
 * the standing state — is what drives a message. Break it (make the run clear
 * in `after`) and the "cleared" assertion above goes red.
 *
 * Run: npm run notify-checks
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  diffWaiting,
  waitingItems,
  projectBlockerCleared,
  projectQueueChanged,
  projectComment,
  projectBlockerClearedPings,
  renderSlackText,
  type SlackTarget,
  type TargetResolver,
} from "../src/lib/notify/projection.ts";
import { realSlackPoster, StubSlackPoster, slackEnabled } from "../src/lib/notify/poster.ts";
import { mapSlackReply, applyAskAnswer, type AskAnswerIntent } from "../src/lib/notify/inbound.ts";
import { runBlockerClearedPings } from "../src/lib/notify/trigger.ts";
import type { WorkflowSummary } from "../src/lib/workflow/attention.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

/* ---- the REAL dictionary, so the rendered sentence is what a person reads --- */
const here = dirname(fileURLToPath(import.meta.url));
const en = JSON.parse(readFileSync(join(here, "../src/messages/en.json"), "utf8")) as Record<string, unknown>;
const t = (key: string, vars: Record<string, string | number> = {}): string => {
  let node: unknown = en;
  for (const part of key.split(".")) node = (node as Record<string, unknown>)?.[part];
  const template = typeof node === "string" ? node : key;
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
};

/* ---------------------------------------------------------------- fixtures --- */
const run = (over: Partial<WorkflowSummary> = {}): WorkflowSummary => ({
  runId: "run-1",
  projectId: "proj-1",
  orgId: "org-1",
  workflowRow: "feature_development",
  outputName: "survey-upload",
  machine: "software",
  status: "blocked_ask",
  state: "waiting",
  waitingReason: "ask",
  decisionPoint: null,
  pendingAskId: "ask-1",
  station: 3,
  stage: null,
  lastEvent: null,
  startedAt: "2026-09-05T10:00:00.000Z",
  updatedAt: "2026-09-05T10:00:00.000Z",
  href: "/projects/proj-1/workflows/run-1",
  ...over,
});

const toChannel: TargetResolver = (r) => ({ kind: "channel", channelId: `chan-${r.orgId}` });
const unresolvedResolver: TargetResolver = (r) => ({ kind: "unresolved", orgId: r.orgId, note: "no map" });

/* ========================================================== 1. PROJECTION === */

// waitingItems keeps only state==="waiting" with a reason.
{
  const items = waitingItems([
    run(),
    run({ runId: "run-2", state: "in_progress", waitingReason: null }),
    run({ runId: "run-3", state: "completed", waitingReason: null }),
  ]);
  check("waitingItems keeps only the waiting rows", items.length === 1 && items[0].runId === "run-1",
    `${items.length} item(s)`);
  check("waitingItems carries the folder name a person typed", items[0]?.name === "survey-upload");
}

// A run with no output_name falls back to the run id, never a blank.
{
  const items = waitingItems([run({ outputName: null })]);
  check("waitingItems falls back to the run id when unnamed", items[0]?.name === "run-1");
}

// blocker_cleared payload.
{
  const item = waitingItems([run()])[0];
  const m = projectBlockerCleared(item, toChannel);
  const text = renderSlackText(t, m);
  check("blocker_cleared: kind + textKey", m.kind === "blocker_cleared" && m.textKey === "notify.blockerCleared");
  check("blocker_cleared: target from the resolver", m.target.kind === "channel" && (m.target as { channelId: string }).channelId === "chan-org-1");
  check("blocker_cleared: reason carried as a LABEL KEY, not a sentence", m.vars.reasonKey === "workflow.reason.ask");
  check("blocker_cleared: rendered text names the run, the reason and the link",
    text.includes("survey-upload") && text.includes("Needs an answer") && text.includes(item.href),
    text);
}

// queue_changed payload.
{
  const item = waitingItems([run({ waitingReason: "gate" })])[0];
  const m = projectQueueChanged(item, toChannel);
  const text = renderSlackText(t, m);
  check("queue_changed: kind + textKey", m.kind === "queue_changed" && m.textKey === "notify.queueChanged");
  check("queue_changed: rendered text names run, reason, link",
    text.includes("survey-upload") && text.includes("Next gate not yet opened") && text.includes(item.href), text);
}

// comment payload.
{
  const m = projectComment({ runId: "run-1", orgId: "org-1", name: "survey-upload", commenter: "P'Kob", href: "/x" }, toChannel);
  const text = renderSlackText(t, m);
  check("comment: kind + commenter carried and rendered",
    m.kind === "comment" && m.vars.commenter === "P'Kob" && text.includes("P'Kob") && text.includes("survey-upload"), text);
}

// diffWaiting: the TRANSITION is the event, not the standing state.
{
  const before = [run({ runId: "a" }), run({ runId: "b" })];
  const after = [run({ runId: "b" }), run({ runId: "c" })]; // a cleared, c added, b unchanged
  const d = diffWaiting(before, after);
  check("diffWaiting: cleared is what left the waiting set", d.cleared.length === 1 && d.cleared[0].runId === "a");
  check("diffWaiting: added is what entered it", d.added.length === 1 && d.added[0].runId === "c");
}

// projectBlockerClearedPings emits ONLY the cleared half (#54 = one event).
{
  const before = [run({ runId: "a" }), run({ runId: "b" })];
  const after = [run({ runId: "c" })]; // a,b cleared; c added
  const pings = projectBlockerClearedPings(before, after, toChannel);
  check("#54: only blocker-cleared pings are produced, never the added half",
    pings.length === 2 && pings.every((p) => p.kind === "blocker_cleared"), `${pings.length} ping(s)`);
}

/* ============================================================= 2. POSTER === */

// The real poster refuses when disabled — and does NOT touch the network.
{
  const realFetch = globalThis.fetch;
  let networkTouched = false;
  // @ts-expect-error — swapping fetch for the duration of the refusal checks.
  globalThis.fetch = () => { networkTouched = true; throw new Error("network was called"); };
  try {
    const disabled = realSlackPoster({} as NodeJS.ProcessEnv);
    const r1 = await disabled.post({ target: { kind: "channel", channelId: "c" }, text: "x" });
    check("poster refuses when the flag is off", !r1.ok && r1.refused === true && r1.reason === "slack_disabled", JSON.stringify(r1));

    const enabledNoToken = realSlackPoster({ KARANT_SLACK_ENABLE: "1" } as NodeJS.ProcessEnv);
    const r2 = await enabledNoToken.post({ target: { kind: "channel", channelId: "c" }, text: "x" });
    check("poster refuses when the bot token is absent", !r2.ok && r2.refused === true && r2.reason === "no_token", JSON.stringify(r2));

    const enabledUnresolved = realSlackPoster({ KARANT_SLACK_ENABLE: "1", SLACK_BOT_TOKEN: "xoxb-x" } as NodeJS.ProcessEnv);
    const target: SlackTarget = { kind: "unresolved", orgId: "org-1", note: "no map" };
    const r3 = await enabledUnresolved.post({ target, text: "x" });
    check("poster refuses an unresolved target", !r3.ok && (r3 as { refused: boolean }).refused === true && r3.reason === "unresolved_target", JSON.stringify(r3));

    check("no refusal path opened the network", networkTouched === false);
  } finally {
    globalThis.fetch = realFetch;
  }
}

// slackEnabled reads only the "1" flag.
check("slackEnabled is off unless the flag is exactly '1'",
  slackEnabled({} as NodeJS.ProcessEnv) === false &&
  slackEnabled({ KARANT_SLACK_ENABLE: "true" } as NodeJS.ProcessEnv) === false &&
  slackEnabled({ KARANT_SLACK_ENABLE: "1" } as NodeJS.ProcessEnv) === true);

// The stub records calls and sends nothing.
{
  const stub = new StubSlackPoster();
  const r = await stub.post({ target: { kind: "channel", channelId: "c" }, text: "hello" });
  check("stub records the call and reports ok", r.ok === true && stub.sent.length === 1 && stub.sent[0].text === "hello");
}

// The trigger delivers one ping per cleared blocker, through whatever poster it is handed.
{
  const stub = new StubSlackPoster();
  const before = [run({ runId: "a" }), run({ runId: "b" })];
  const after = [run({ runId: "b" })];
  const delivered = await runBlockerClearedPings({ before, after, resolve: toChannel, t, poster: stub });
  check("trigger delivers one blocker-cleared ping per cleared run",
    delivered.length === 1 && delivered[0].result.ok === true && stub.sent.length === 1, `${delivered.length} delivered`);
}

/* ==================================================== 3. INBOUND / ONE DOOR === */

// mapSlackReply — pure, fails closed.
check("mapSlackReply rejects a reply that names no ask", mapSlackReply({ text: "yes" }).ok === false);
check("mapSlackReply rejects an empty reply", mapSlackReply({ askId: "ask-1" }).ok === false);
{
  const r = mapSlackReply({ askId: "ask-1", selectedOptionId: "opt-2", slackUserId: "U1" });
  check("mapSlackReply maps an option reply to an intent",
    r.ok === true && r.intent.askId === "ask-1" && r.intent.optionId === "opt-2" && r.intent.slackUserId === "U1");
}
{
  const r = mapSlackReply({ askId: "ask-1", text: "  go with A  " });
  check("mapSlackReply trims and keeps typed text", r.ok === true && r.intent.text === "go with A" && r.intent.optionId === null);
}

// applyAskAnswer — the write, through a stubbed Ctx. Proves the shape without a database.
type Behaviour = { data: { id: string }[] | null; error: { message: string } | null };
function fakeCtx(behaviour: Behaviour) {
  const calls: { table?: string; update?: Record<string, unknown>; eq: [string, unknown][]; select?: string } = { eq: [] };
  const builder: Record<string, unknown> = {};
  builder.update = (v: Record<string, unknown>) => { calls.update = v; return builder; };
  builder.eq = (k: string, v: unknown) => { calls.eq.push([k, v]); return builder; };
  builder.select = (c: string) => { calls.select = c; return Promise.resolve(behaviour); };
  const supabase = { from: (table: string) => { calls.table = table; return builder; } };
  const ctx = { supabase, t: (k: string) => k } as unknown as Parameters<typeof applyAskAnswer>[0];
  return { ctx, calls };
}
const intent: AskAnswerIntent = { askId: "ask-1", optionId: "opt-2", text: null, slackUserId: "U1" };

{
  const { ctx, calls } = fakeCtx({ data: [{ id: "ask-1" }], error: null });
  const r = await applyAskAnswer(ctx, intent);
  check("applyAskAnswer targets the asks table", calls.table === "asks");
  check("applyAskAnswer sets state=answered with an answer object and a timestamp",
    calls.update?.state === "answered" &&
    typeof calls.update?.answered_at === "string" &&
    (calls.update?.answer as Record<string, string>)?.option_id === "opt-2" &&
    (calls.update?.answer as Record<string, string>)?.via_slack_user === "U1");
  check("applyAskAnswer scopes to the ask id and the OPEN state",
    calls.eq.some(([k, v]) => k === "id" && v === "ask-1") && calls.eq.some(([k, v]) => k === "state" && v === "open"));
  check("applyAskAnswer selects back to count rows (refused-write-as-success lesson)", calls.select === "id");
  check("applyAskAnswer reports ok when a row was updated", r.ok === true);
}

// Zero rows updated is a REFUSAL, not a silent success (PostgREST reports RLS-refused writes as 0 rows).
{
  const { ctx } = fakeCtx({ data: [], error: null });
  const r = await applyAskAnswer(ctx, intent);
  check("applyAskAnswer treats zero rows as not-applied", r.ok === false && (r as { message: string }).message === "notify.error.answerNotApplied");
}

// A PostgREST error is surfaced, not swallowed.
{
  const { ctx } = fakeCtx({ data: null, error: { message: "permission denied" } });
  const r = await applyAskAnswer(ctx, intent);
  check("applyAskAnswer surfaces a write error", r.ok === false && (r as { message: string }).message === "notify.error.answerFailed");
}

/* ============================================================== CANARY ====== */

// A run waiting in BOTH snapshots must produce NO ping — the event is the
// transition. If the diff ever fired on standing state, this goes red.
{
  const before = [run({ runId: "stuck" })];
  const after = [run({ runId: "stuck" })];
  const pings = projectBlockerClearedPings(before, after, unresolvedResolver);
  check("CANARY: a still-waiting run produces no ping (transition, not state)", pings.length === 0, `${pings.length} ping(s)`);
}

summary({ name: "notify-checks", passed, failed, skipped: 0 });
