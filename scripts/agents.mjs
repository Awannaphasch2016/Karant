#!/usr/bin/env node
// agents — the observation half of the agent-coordination control pane.
//
//   node scripts/agents.mjs record --id <name> --task "<what>" [--branch B]
//        [--change <ChangeWork unit>] [--report <handle>] [--why "<reason>"]
//        [--status running|done|failed|stopped] [--source session|backfilled]
//   node scripts/agents.mjs done --id <name> [--report <handle>] [--note "…"]
//   node scripts/agents.mjs snapshot            # hook payload on stdin
//   node scripts/agents.mjs list
//   node scripts/agents.mjs render              # writes docs/reports/cp-body.html
//
// WHY OBSERVE-FIRST, and why this is a file rather than a Karant table.
//
// Anak asked for the agent-coordination control pane IN Karant's UI. The gap
// record already holds the ordering that request must respect
// (g-20260831-ac3089): OBSERVE -> DECLARE -> ENFORCE, in that order — and
// today NOTHING reports agent runs anywhere Karant could read
// (g-20260831-59beba). A UI built before the reporting path exists would be a
// station that verifies nothing: a pane that LOOKS like observability over a
// table nothing writes. So this file is the reporting path, built first, on
// the cheapest substrate that survives the machine (git), exactly as the gap
// ledger was. Maturing it into Karant tables + run_events is the DECLARED
// promotion path — work-graph now, signal layer later, absorbed if it earns it.
//
// TWO WRITERS, ON PURPOSE:
//   record/done — the orchestrator, at launch and at report time. Rich fields:
//                 why, branch, ChangeWork unit, the report handle the work
//                 lands in. Only the launcher knows these.
//   snapshot    — the Stop hook, automatically, from the OBSERVED
//                 background_tasks field (docs/record/hook-payloads.md). Poor
//                 fields but ZERO memory required — it fires whether or not
//                 anyone remembered to record. The two cross-check each other:
//                 a snapshot id with no record row is a lane the orchestrator
//                 never wrote down, which is itself a finding.
//
// APPEND-ONLY, like gaps.jsonl: a run's end is a second line, never an edit.

import { appendFileSync, readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = resolve(REPO, "docs/record/agent-runs.jsonl");
const BODY = resolve(REPO, "docs/reports/cp-body.html");

const argv = process.argv.slice(2);
const cmd = argv[0];

function flag(name) {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
}

function append(row) {
  mkdirSync(dirname(FILE), { recursive: true });
  appendFileSync(FILE, JSON.stringify(row) + "\n", "utf8");
  console.log(JSON.stringify(row));
}

function readAll() {
  if (!existsSync(FILE)) return [];
  return readFileSync(FILE, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l, i) => {
      try {
        return JSON.parse(l);
      } catch {
        return { type: "unparseable", line: i + 1, raw: l.slice(0, 80) };
      }
    });
}

/*
  Fold the append-only log into current state. Later lines win per id;
  snapshots update status only — they never overwrite the launcher's richer
  fields, because the hook knows less than the orchestrator does.
*/
function fold(rows) {
  const runs = new Map();
  let lastSnapshot = null;
  for (const r of rows) {
    if (r.type === "snapshot") {
      lastSnapshot = r;
      for (const t of r.tasks ?? []) {
        if (t.type === "monitor") continue; // monitors are not work
        const prev = runs.get(t.id) ?? { id: t.id, source: "snapshot-only" };
        runs.set(t.id, { ...prev, task: prev.task ?? t.description, status: t.status, seenAt: r.at });
      }
      continue;
    }
    if (r.type === "record" || r.type === "done") {
      const prev = runs.get(r.id) ?? {};
      runs.set(r.id, { ...prev, ...r, type: undefined });
    }
  }
  return { runs: [...runs.values()], lastSnapshot };
}

const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/*
  THE RUN ALSO GOES TO THE SHARED RECORD, not only to this file.

  Anak, 2026-09-20: a unit, the thing that runs it, and the thing that checks
  whether it survived must not share a mortality span — "if X dissolves, the
  thing that checks it cannot dissolve, otherwise it does not hold the property
  it is supposed to have." A checker sharing fate with the checked is not a
  failing checker; it stops being one.

  docs/record/agent-runs.jsonl is a file ON THE DYING BOX. Twice on 2026-09-20 a
  recon agent was killed by a codespace recycle and wrote NOTHING — no row, no
  alarm, no trace except somebody going to look. The launch was recorded to a
  file that died with the launcher.

  A row on the shared record survives the body that wrote it, so an off-box
  checker can see "started, never finished" and say so. This does NOT stop the
  death — it makes it visible, which is the checker separation and not the
  producer separation. The producer lift is a different, larger piece of work.

  It is BEST-EFFORT by construction: a failure to reach the record must never
  stop a run being recorded locally, because the local file is the fallback and
  a reporting path that can block the thing it reports on is worse than no
  reporting path.
*/
const toRecord = (id, cmd, task, status) => {
  try {
    execFileSync("node", [resolve(REPO, "scripts/record.mjs"), "append",
      "--kind", "signal", "--channel", "app", "--actor", `unit:${id}`,
      "--trust", "system", "--ref", `unit-run:${id}`,
      "--body", `${cmd === "done" ? "FINISHED" : "STARTED"} unit ${id} · status=${status}` +
                (task ? ` · ${String(task).slice(0, 300)}` : "")],
      { stdio: ["ignore", "ignore", "pipe"], timeout: 20000 });
  } catch (e) {
    /* Say it out loud on stderr. A silent best-effort is indistinguishable
       from a working one, which is the defect this whole change exists for. */
    console.error(`agents: record append failed for ${id} — the local row stands, the shared one does not.`);
  }
};

if (cmd === "record" || cmd === "done") {
  const id = flag("id");
  if (!id) {
    console.error(`agents: --id is required. A run nobody can name is a run nobody can find.`);
    process.exit(1);
  }
  append({
    type: cmd,
    at: new Date().toISOString(),
    id,
    ...(flag("task") ? { task: flag("task") } : {}),
    ...(flag("why") ? { why: flag("why") } : {}),
    ...(flag("branch") ? { branch: flag("branch") } : {}),
    ...(flag("change") ? { change: flag("change") } : {}),
    ...(flag("report") ? { report: flag("report") } : {}),
    ...(flag("note") ? { note: flag("note") } : {}),
    status: flag("status") ?? (cmd === "done" ? "done" : "running"),
    source: flag("source") ?? "session",
  });
  toRecord(id, cmd, flag("task") ?? flag("note"), flag("status") ?? (cmd === "done" ? "done" : "running"));
} else if (cmd === "snapshot") {
  // Hook payload on stdin. Silent no-op when there is nothing — a snapshot of
  // zero lanes is information only when a run row says something SHOULD run,
  // and the renderer computes that; writing empty snapshots would just grow
  // the file every turn forever.
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (d) => (raw += d));
  process.stdin.on("end", () => {
    try {
      const input = raw.trim() ? JSON.parse(raw) : null;
      const tasks = (input?.background_tasks ?? []).filter((t) => t && t.type !== "monitor");
      if (tasks.length === 0) process.exit(0);
      append({
        type: "snapshot",
        at: new Date().toISOString(),
        session: input?.session_id?.slice(0, 8),
        tasks: tasks.map((t) => ({ id: t.id, type: t.type, status: t.status, description: t.description })),
      });
    } catch {
      process.exit(0); // the recorder is never allowed to matter
    }
  });
} else if (cmd === "list") {
  const { runs, lastSnapshot } = fold(readAll());
  for (const r of runs) {
    console.log(
      `${(r.status ?? "?").padEnd(8)} ${r.id.padEnd(22)} ${String(r.task ?? "").slice(0, 60)}` +
        (r.branch ? `  [${r.branch}]` : "") +
        (r.report ? `  →${r.report}` : ""),
    );
  }
  console.log(
    `\n${runs.length} run(s) · last hook snapshot: ${lastSnapshot ? lastSnapshot.at : "NEVER — the hook has not seen a lane yet"}`,
  );
} else if (cmd === "render") {
  const { runs, lastSnapshot } = fold(readAll());
  const running = runs.filter((r) => r.status === "running");
  const finished = runs.filter((r) => r.status !== "running");
  const unattributed = runs.filter((r) => r.source === "snapshot-only");

  const row = (r) => `
      <tr>
        <td class="k">${esc(r.id).slice(0, 20)}</td>
        <td><span class="mv ${r.status === "running" ? "agent" : r.status === "failed" ? "human" : "done"}">${esc(r.status ?? "?")}</span></td>
        <td>${esc(r.task ?? "—")}${r.why ? `<br><span style="color:var(--muted);font-size:12px">${esc(r.why)}</span>` : ""}</td>
        <td class="k">${esc(r.branch ?? "—")}</td>
        <td class="k">${esc(r.change ?? "—")}</td>
        <td class="k">${r.report ? esc(r.report) : "—"}</td>
        <td class="k" style="color:var(--muted)">${esc((r.at ?? r.seenAt ?? "").slice(0, 16).replace("T", " "))}</td>
      </tr>`;

  const table = (title, rs) =>
    rs.length === 0
      ? `<p style="color:var(--muted)">${title}: none.</p>`
      : `<h3>${title} (${rs.length})</h3>
  <div class="scroller"><table class="bind">
    <thead><tr><th>id</th><th>status</th><th>task · why</th><th>branch</th><th>Change</th><th>report</th><th>at</th></tr></thead>
    <tbody>${rs.map(row).join("")}</tbody>
  </table></div>`;

  const body = `<div class="page">

<header>
  <p class="eyebrow">Control pane <strong>CP</strong> · standing view · regenerated ${esc(new Date().toISOString().slice(0, 16).replace("T", " "))} UTC</p>
  <h1>The agent lanes, observed</h1>
  <p class="lede">Every agent run this harness launches, with why it ran, the branch it worked, the ChangeWork unit it belonged to, and the report its output landed in. <em>Observation only — see the honesty box.</em></p>
  <div class="verdict">
    <p class="vh">Right now</p>
    <p><strong>${running.length} running · ${finished.length} finished · ${unattributed.length} seen by the hook but never recorded by the launcher.</strong></p>
    <p>Last automatic snapshot: <span class="mono">${esc(lastSnapshot ? lastSnapshot.at : "NEVER")}</span>${lastSnapshot ? "" : " — the Stop hook has not observed a lane yet; until it does, this page shows only what the launcher remembered to write"}.</p>
  </div>
</header>

<section class="entry"><div class="gut"><dl>
  <dt>What this is</dt><dd>The OBSERVE rung, only</dd>
  <dt>Substrate</dt><dd><span class="mono">docs/record/agent-runs.jsonl</span>, append-only</dd>
  <dt>Writers</dt><dd>the launcher (rich) + the Stop hook (automatic)</dd>
</dl></div><div class="body">
  <h2>Runs</h2>
  ${table("Running", running)}
  ${table("Finished", finished)}
  <div class="worry"><b>What this page is not, said before anyone relies on it.</b>
  It cannot DECLARE a file scope and it cannot ENFORCE one — those are the next
  two rungs (observe → declare → enforce) and building them out of order was the
  named failure this page exists to avoid. A run absent here is <em>unrecorded, not
  idle</em>: the launcher writes rows by discipline and the hook only sees lanes
  alive at a Stop. Coordination between runs is shown only as far as the
  <em>branch</em> and <em>Change</em> columns imply it — nothing here knows two agents
  share a file. And rows marked <span class="mono">backfilled</span> were reconstructed
  from session memory, which this project has measured to be an unreliable queue.</div>
</div></section>

<section class="silence">
  <h3 class="eyebrow">The promotion path, already ruled</h3>
  <p>File in the work graph now → typed signals later → absorbed into Karant (agent runs into <span class="mono">run_events</span>, this pane into the product UI) if it proves useful. The Karant-UI half is a Change for after the 2026-09-03 freeze; this page is what can exist during it.</p>
</section>

<footer>
  <p><strong>⚠ AI draft · not reviewed.</strong> Regenerate with <span class="mono">node scripts/agents.mjs render</span> then republish. Status colours: teal running · outline done · amber failed. The ledger is append-only; a run's end is a second line, never an edit.</p>
</footer>

</div>
`;
  writeFileSync(BODY, body, "utf8");
  console.log(`wrote ${BODY} — build with: bash docs/reports/build.sh cp "The Agent Lanes, Observed"`);
} else {
  console.log(
    [
      'node scripts/agents.mjs record --id <name> --task "…" [--branch B] [--change U] [--report H] [--why "…"]',
      'node scripts/agents.mjs done   --id <name> [--report H] [--note "…"]',
      "node scripts/agents.mjs snapshot   # hook payload on stdin",
      "node scripts/agents.mjs list · render",
    ].join("\n"),
  );
  process.exit(cmd ? 1 : 0);
}
