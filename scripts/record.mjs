#!/usr/bin/env node
// record — the rung-2 CLI over the shared record (scripts/ops-log/0003).
//
// WHY THIS EXISTS (Capability ladder, CONTEXT.md): record_events went rung 1
// (SQL) -> rung 3 (credential-reachable functions) and SKIPPED rung 2 — a CLI
// any engine or machine can run without setup. That hole is why a second body
// (Codex, a Daytona sandbox) cannot reach the record. This is that rung.
//
// Reaches Postgres the way scripts/ is permitted to (CLAUDE.md: the pg/ORM ban
// is src/ and mcp/ only; scripts use psql + a connection string). Connection
// comes from OPS_LOG_DB_URL — the SESSION POOLER string, doppler ops/dev.
//
// It calls the record's own SECURITY DEFINER functions, so the cage holds: no
// direct INSERT, seq assigned under the advisory lock, sensitivity filtered by
// record_clearance(). The CLI adds NO authority the caller did not already have.
import { execFileSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";

const DB = process.env.OPS_LOG_DB_URL;
// REST mode (MMP-3, the second-body path): reach the record over 443/PostgREST
// instead of the 5432 pooler — needs no postgres port and no full-power
// credential. OPS_REST_URL=https://<ref>.supabase.co · OPS_REST_KEY=<anon|service>.
const REST = process.env.OPS_REST_URL, RESTKEY = process.env.OPS_REST_KEY;

/*
  FLUSH-SAFE EMIT (g-20260917: the record's own reader was truncating at
  exactly 65536 bytes). When stdout is a PIPE, writes are asynchronous —
  `console.log(big)` followed by `process.exit()` kills the flush at the
  64KB pipe buffer and every consumer silently receives half a document.
  Never `process.exit()` after emitting; set exitCode and let Node drain.
*/
const emit = (text, code = 0) => {
  /* NEVER process.exit() after a large write: with a PIPE the write is
     async and exit kills the drain at the 64KB pipe buffer — measured
     2026-09-17, exactly 65536 bytes to a pipe vs 200228 to a file, which
     is how the bug hid. Set exitCode and let the event loop drain. */
  process.exitCode = code;
  process.stdout.write(text.endsWith("\n") ? text : text + "\n");
};

const restRpc = async (fn, body) => {
  const r = await fetch(`${REST}/rest/v1/rpc/${fn}`, { method: "POST",
    headers: { apikey: RESTKEY, authorization: `Bearer ${RESTKEY}`, "content-type": "application/json" },
    body: JSON.stringify(body) });
  if (!r.ok) { console.error(`REST ${fn} failed: ${r.status} ${await r.text().catch(()=>"")}`); process.exit(4); }
  return r.json();
};
const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };

const usage = `record — read and append the shared record from any machine

  record read [--after <seq>] [--limit <n>] [--json]
        the rows this caller is cleared to see, seq > after, plus the
        WITHHELD count for the same window (a filtered read stays honest).
  record gaps                 sequence holes — a reader can CHECK completeness
  record append --kind <k> --channel <c> --actor <a> --trust <t> [--body <b>]
        [--ref <name>] [--payload <json>] [--engine <e>] [--sensitivity <0-50>]
        event_id is minted client-side, so a retry is idempotent.

  Needs OPS_LOG_DB_URL (session pooler, doppler ops/dev) and psql on PATH.
  Verdict-shaped: exits non-zero and says why on any failure — never a silent
  empty read that reads like "nothing there".`;

if (!cmd || cmd === "help" || cmd === "--help") { console.log(usage); process.exit(cmd ? 0 : 1); }
if (!DB && !REST) { console.error("REFUSED: neither OPS_LOG_DB_URL nor OPS_REST_URL/KEY set — cannot reach the record.\nRun under: doppler run -p ops -c dev -- node scripts/record.mjs " + argv.join(" ")); process.exit(3); }

const psql = (sql, args = []) => {
  try {
    return execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-tAqc", sql, ...args],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) { console.error("psql failed:\n" + (e.stderr || e.message)); process.exit(4); }
};
const lit = (s) => (s === undefined || s === null ? "null" : `'${String(s).replace(/'/g, "''")}'`);

if (cmd === "read" && REST) {
  const after0 = Number(flag("after", 0)), page = Math.min(Number(flag("limit", 5000)), 5000);
  let rows = [], cursor = after0;
  for (;;) {
    const batch = await restRpc("record_read", { p_after: cursor, p_limit: page });
    rows = rows.concat(batch);
    if (batch.length < page) break;
    cursor = batch[batch.length - 1].seq;
  }
  const withheld = (await restRpc("record_withheld", { p_after: after0, p_limit: page }));
  if (argv.includes("--json")) emit(JSON.stringify({ rows, withheld }, null, 2));
  else emit(rows.map((r) => `#${r.seq}  ${r.at}  ${r.channel}/${r.kind}  ${r.actor}${r.ref?" ->"+r.ref:""}  ${r.body??""}`.trim()).join("\n") + `\n— ${rows.length} row(s); ${withheld} withheld (REST mode)`);
}

if (cmd === "read" && !REST) {
  // PAGES THE FULL RECORD (g-20260915-468f77: the silent 5000 cap read a
  // truncated world). --limit now bounds one page, not the truth; we loop
  // record_read until a short page. Withheld counts accumulate per page.
  const after0 = Number(flag("after", 0)), page = Math.min(Number(flag("limit", 5000)), 5000);
  let parsed = [], withheldN = 0, cursor = after0;
  for (;;) {
    const rows = psql(`select json_agg(t) from (select seq, at, body, actor, trust, channel, kind, ref, sensitivity, engine, payload from record_read(${cursor}, ${page})) t;`).trim();
    const w = psql(`select record_withheld(${cursor}, ${page});`).trim();
    withheldN += Number(w) || 0;
    const batch = rows && rows !== "" ? JSON.parse(rows) : [];
    parsed = parsed.concat(batch);
    if (batch.length < page) break;
    cursor = batch[batch.length - 1].seq;
  }
  const withheld = String(withheldN);
  if (argv.includes("--json")) { emit(JSON.stringify({ rows: parsed, withheld: Number(withheld) }, null, 2)); }
  else {
    for (const r of parsed) console.log(`#${r.seq}  ${r.at}  ${r.channel}/${r.kind}  ${r.actor}${r.ref ? "  ->" + r.ref : ""}  ${r.body ?? ""}`.trim());
    console.log(`— ${parsed.length} row(s); ${withheld} withheld above this clearance (absent ≠ zero)`);
  }
  process.exit(0);
}

if (cmd === "gaps") { console.log(psql(`select coalesce(json_agg(g)::text,'[]') from record_gaps() g;`).trim()); process.exit(0); }

if (cmd === "append" && REST && !DB) {
  // REST append (MMP-4): same record_append RPC, over 443. Runs only when
  // psql is NOT available (a body); the codespace keeps the pooler path.
  const kind = flag("kind"), channel = flag("channel"), actor = flag("actor"), trust = flag("trust");
  if (!kind || !channel || !actor || !trust) { console.error("REFUSED: append needs --kind --channel --actor --trust"); process.exit(2); }
  const ref = flag("ref", null), eventId = flag("event-id", randomUUID());
  const refHash = ref ? createHash("sha256").update(ref).digest("hex").slice(0, 16) : null;
  const out = await restRpc("record_append", {
    p_event_id: eventId, p_at: flag("at", new Date().toISOString()),
    /* `--body`, the SAME flag the psql path reads at line ~138. This read
       `--recorded-body` and defaulted to "unknown", so every REST append
       silently wrote the literal string "unknown" as its body while exiting 0
       — a wrong value reported as success, which is the same failure shape as
       PostgREST reporting a refused write as zero rows. Found 2026-09-20 when
       an ops-room binding landed with body "unknown" and the room it created
       became unreadable to the next reader. `--recorded-body` is still
       accepted so any caller written against the old name keeps working. */
    p_body: flag("body", flag("recorded-body", "unknown")), p_actor: flag("actor"), p_trust: trust,
    p_channel: channel, p_kind: kind, p_payload: JSON.parse(flag("payload", "{}")),
    p_ref: ref, p_ref_hash: refHash, 
    p_sensitivity: Number(flag("sensitivity", 0)), p_engine: flag("engine", "unknown") });
  const row = Array.isArray(out) ? out[0] : out;
  console.log(`appended: ${row.seq}|${row.landed_at}  (event_id ${eventId})`);
  process.exit(0);
}

if (cmd === "append") {
  const kind = flag("kind"), channel = flag("channel"), actor = flag("actor"), trust = flag("trust");
  if (!kind || !channel || !actor || !trust) { console.error("REFUSED: append needs --kind --channel --actor --trust"); process.exit(2); }
  const body = flag("body", null), ref = flag("ref", null), engine = flag("engine", "unknown");
  const sensitivity = Number(flag("sensitivity", 0)), payload = flag("payload", "{}");
  const eventId = flag("event-id", randomUUID());
  const refHash = ref ? createHash("sha256").update(ref).digest("hex").slice(0, 16) : null;
  const at = flag("at", null); // caller may supply the claimed time; else now()
  const sql = `select seq, landed_at from record_append(${lit(eventId)}, ${at ? lit(at) : "now()"}, `
    /* `body`, the variable read from --body four lines up. This passed
       `flag("recorded-body", "unknown")` and NEVER USED `body` — a dead
       variable beside a wrong flag name, so the documented --body flag wrote
       the literal string "unknown" on this path while exiting 0 and printing
       "appended: <seq>". A wrong value reported as success. Found 2026-09-20
       after three records this session (a plan, a standing reminder, a cost
       pause) landed with empty bodies and nobody noticed, because the ref
       survived and only the ref was ever read back. --recorded-body stays
       accepted so any caller written against it keeps working. */
    + `${lit(body ?? flag("recorded-body", "unknown"))}, ${lit(actor)}, ${lit(trust)}, ${lit(channel)}, ${lit(kind)}, `
    + `${lit(payload)}::jsonb, ${lit(ref)}, ${lit(refHash)}, null, ${sensitivity}::smallint, ${lit(engine)});`;
  const out = psql(sql).trim();
  console.log(`appended: ${out}  (event_id ${eventId})`);
  process.exit(0);
}

/*
  GUARDED: this used to fire unconditionally at the end of the file. The
  REST read block returns without exiting (so a large write can drain),
  fell through to here, and this process.exit(2) killed the drain at the
  64KB pipe buffer — every piped consumer silently received half a
  document while a FILE redirect looked perfect, which is exactly how the
  bug hid for days (g-20260917). Only unknown commands may exit here.
*/
if (!["read", "append", "gaps"].includes(cmd)) {
  console.error(`unknown command: ${cmd}\n\n${usage}`); process.exit(2);
}
