#!/usr/bin/env node
// Revive a dead harness seat by NAME.
//
// WHY THIS EXISTS
// A seat that dies leaves ListAgents — which is exactly when you need to reach
// it, and exactly when its name stops resolving. Its conversation is intact on
// disk; only the process is gone. This brings the process back onto the same
// transcript so POKEs route to it again.
//
// THE DISCOVERY THIS FILE ENCODES
// `claude --resume` needs a TTY to draw its session picker. Spawned from a
// tool's Bash it gets none, and it dies silently — a 2026-09-05 attempt
// (session d84cf677) concluded from that failure that an agent could not do
// this at all. The conclusion was too strong: `script` allocates a pseudo-
// terminal, `setsid` detaches it from this process group, and stdin must stay
// OPEN (a `/dev/null` stdin is EOF, and the child quits on it).
//
// WHAT IT CANNOT DO
//   · a seat on ANOTHER machine, or a Remote Control seat — sessions come
//     alive where they are started, and nothing here reaches across
//   · promise the revived seat comes back QUIET. Resume replays the tail of
//     its last turn, so it may start working immediately, unattended. Measured
//     on the first real revive (racing, 2026-09-08) — see --help.
//
// SCOPE, DELIBERATELY OPEN (Nordize, 2026-09-08)
// Any seat may revive any other seat. That is not an oversight: the seats are
// one account, one machine, one checkout, and identity is DECLARED rather than
// authenticated, so a permission check here would enforce a boundary that does
// not exist while implying one that does. When Karant is really multi-tenant,
// this retires with the interim it was built for.

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const SESSIONS_DIR = join(homedir(), ".claude", "sessions");
const SOCK_DIR = "/tmp/cc-socks";

/** Every seat record on this machine, newest first. */
function records() {
  if (!existsSync(SESSIONS_DIR)) return [];
  const out = [];
  for (const f of readdirSync(SESSIONS_DIR)) {
    if (!f.endsWith(".json")) continue;
    try {
      const d = JSON.parse(readFileSync(join(SESSIONS_DIR, f), "utf8"));
      if (!d?.name || !d?.sessionId) continue;
      out.push({ ...d, seen: d.updatedAt ?? d.startedAt ?? 0 });
    } catch {
      /* a half-written record is not an error, it is just not a candidate */
    }
  }
  return out.sort((a, b) => b.seen - a.seen);
}

/**
 * A pid is alive only if the process exists, is the SAME process that
 * registered (pids are recycled — field 22 of /proc/<pid>/stat is the start
 * time, and the record keeps it as `procStart` for exactly this reason), and
 * still holds its socket. Without the procStart compare, a recycled pid
 * reports a dead seat as live and the revive is refused for nothing.
 */
function alive(r) {
  if (!r.pid || !existsSync(`/proc/${r.pid}`)) return false;
  if (r.procStart) {
    try {
      const stat = readFileSync(`/proc/${r.pid}/stat`, "utf8");
      // comm can contain spaces/parens; everything after the last ')' is safe.
      const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      if (fields[19] !== String(r.procStart)) return false; // field 22 overall
    } catch {
      return false;
    }
  }
  return r.messagingSocketPath ? existsSync(r.messagingSocketPath) : true;
}

/** Newest record per name — the seat's current identity. */
function seats() {
  const byName = new Map();
  for (const r of records()) if (!byName.has(r.name)) byName.set(r.name, r);
  return byName;
}

const ago = (ms) => {
  if (!ms) return "unknown";
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
};

function list() {
  const all = seats();
  const live = [...all.values()].filter(alive);
  const dead = [...all.values()].filter((r) => !alive(r));
  console.log(`\nLIVE (${live.length}) — nothing to revive:`);
  for (const r of live.sort((a, b) => a.name.localeCompare(b.name)))
    console.log(`  ${r.name.padEnd(24)} pid ${String(r.pid).padEnd(8)} ${r.status ?? ""}`);
  // "No local process" is NOT "dead": a seat can be alive on another machine
  // over Remote Control, where nothing here can see it. Reporting absence as
  // death would be a confident wrong answer, so say only what was checked.
  console.log(`\nNO LOCAL PROCESS (${dead.length}) — revivable HERE, but check ListAgents first:`);
  console.log(`  (a seat alive elsewhere over Remote Control looks identical from this machine)`);
  for (const r of dead.sort((a, b) => b.seen - a.seen))
    console.log(
      `  ${r.name.padEnd(24)} ${r.sessionId.slice(0, 8)}  last seen ${ago(r.seen)}${
        r.cwd && r.cwd !== process.cwd() ? `  cwd:${r.cwd}` : ""
      }`,
    );
  console.log("");
}

const sockets = () => (existsSync(SOCK_DIR) ? new Set(readdirSync(SOCK_DIR)) : new Set());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function revive(name, { wait = 90 } = {}) {
  const all = seats();

  // Resolve the name. Exact wins; otherwise refuse rather than guess — the
  // wrong pick resumes somebody else's whole conversation.
  let rec = all.get(name);
  if (!rec) {
    const near = [...all.keys()].filter((n) => n.toLowerCase().includes(name.toLowerCase()));
    if (near.length === 1) rec = all.get(near[0]);
    else if (near.length > 1) {
      console.error(`✗ "${name}" matches ${near.length} seats: ${near.join(", ")}`);
      console.error("  Name one exactly. Refusing to guess — a wrong pick resumes the wrong conversation.");
      process.exit(2);
    } else {
      console.error(`✗ No seat named "${name}" has ever registered on this machine.`);
      console.error("  Run with --list to see what exists.");
      process.exit(2);
    }
  }

  if (alive(rec)) {
    console.error(`✗ "${rec.name}" is ALREADY ALIVE (pid ${rec.pid}). Not reviving.`);
    console.error("  Two processes answering one name is worse than the seat being down.");
    process.exit(3);
  }

  if (rec.kind === "remote-control" || rec.entrypoint === "remote-control") {
    console.error(`✗ "${rec.name}" was a Remote Control seat — it lives on another machine.`);
    console.error("  Sessions come alive where they are started. Reopen it there, or at claude.ai/code.");
    process.exit(4);
  }

  const cwd = rec.cwd && existsSync(rec.cwd) ? rec.cwd : process.cwd();
  console.log(`Reviving ${rec.name}`);
  console.log(`  session ${rec.sessionId}`);
  console.log(`  last seen ${ago(rec.seen)} · cwd ${cwd}`);

  const before = sockets();
  const cmd = `claude --dangerously-skip-permissions --resume ${rec.sessionId}`;
  // stdin held open by a pipe that never closes; script gives the PTY that
  // `--resume` needs; setsid detaches so it outlives this process.
  spawn("bash", ["-c", `sleep infinity | setsid script -qc ${JSON.stringify(cmd)} /dev/null >/dev/null 2>&1 &`], {
    cwd,
    detached: true,
    stdio: "ignore",
  }).unref();

  // Verify. A spawn is not a revive: report only what is observed.
  let sock = null;
  for (let i = 0; i < wait; i++) {
    await sleep(1000);
    if (!sock) {
      const fresh = [...sockets()].filter((s) => !before.has(s));
      if (fresh.length) {
        sock = fresh[0];
        console.log(`  ✓ socket ${sock} (${i + 1}s) — process up`);
      }
    }
    const now = seats().get(rec.name);
    if (now && now.pid !== rec.pid && alive(now)) {
      console.log(`  ✓ registered as "${rec.name}" — pid ${now.pid}, addressable`);
      console.log(`\n✓ ${rec.name} is back. History intact; background shells and subagents are not.`);
      console.log("  NOTE: resume replays the tail of its last turn — it may already be working, unattended.");
      return 0;
    }
  }

  // Honest partial state. Absent and clean are different facts.
  if (sock) {
    console.log(`\n⚠ PARTIAL: process is up on ${sock}, but it has not published the name "${rec.name}" yet.`);
    console.log(`  It is probably still loading (large transcripts take a while) or mid-turn.`);
    console.log(`  Re-check with: node scripts/revive-seat.mjs --list`);
    return 0;
  }
  console.error(`\n✗ FAILED: no new socket after ${wait}s. Nothing was revived.`);
  return 1;
}

const argv = process.argv.slice(2);
if (!argv.length || argv[0] === "--help" || argv[0] === "-h") {
  console.log(`
revive-seat — bring a dead harness seat back by name

  node scripts/revive-seat.mjs --list          what is alive, what is revivable
  node scripts/revive-seat.mjs <seat-name>     revive it

Only seats that ran on THIS machine can be revived. Remote Control seats and
sessions on other machines must be reopened where they were started.

A revived seat keeps its whole conversation. It does NOT keep background
shells, in-flight subagents, or its Remote Control link. It may resume its
last turn on its own, with nobody watching — so revive a seat you intend
someone to attend to.
`);
  process.exit(0);
}
if (argv[0] === "--list" || argv[0] === "-l") {
  list();
  process.exit(0);
}
process.exit(await revive(argv[0]));
