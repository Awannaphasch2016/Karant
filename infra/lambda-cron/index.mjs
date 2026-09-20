/*
  karant-cron — ONE function, MANY schedules, discriminated by `source`.

  THE TEMPLATE, AND WHY IT IS ONE. Anak, 2026-09-20, on cost: creating
  instances costs to make and to maintain, so the cheap shape is a template
  whose variations are CONFIGURABLE — and cheaper still is configuring within
  one instance rather than minting a new one per job. Each job here is one
  EventBridge rule plus one branch: no new function, role, deploy or log group.

  Measured before the refactor: the money cost is ZERO either way — 8,640
  invocations a month at 128MB is three orders of magnitude inside the
  perpetual free tier. So "cheapest to run" was never the binding constraint.
  The cost is CREATION and MAINTENANCE, and that is what a template removes.

  THE BOUND, which is his too: bundle only jobs that share a CHANGE RATE and a
  DEPENDENCY SET. A job under active iteration drags a stable beat into every
  deploy (pace layering), and one needing a library the others do not makes the
  body expand for reasons unrelated to its tenants ([[Near-decomposability]]).
  When either stops holding, the job leaves and gets its own function.

  THE AWS FUNCTION KEEPS THE NAME `karant-dispatcher`. It is now a misnomer —
  it serves two jobs — and renaming it is NOT worth doing: a Lambda rename is a
  create-and-delete, which is a transposition, and every transposition puts
  [[Transposition continuity]] at risk. Taking that risk for a cosmetic gain is
  the trade this repo should refuse. A function name is an ADDRESS, not a
  description; the description lives here.

  Tenants today:
    source=beat   rate(5 min)   INV-5 liveness
    source=units  rate(15 min)  orphaned unit runs — the checker

  The dispatcher's beat, lifted off the codespace.

  WHY IT MOVED. The beat ran every 300s inside the development box and died
  with it — four times on 2026-09-20 alone. A liveness signal that shares fate
  with the thing it reports on is not a liveness signal; INV-5's whole point is
  that the checker must not share fate with the checked, and for a year the
  checker was the checked.

  THE VENUE FOLLOWS WHOEVER BILLS THE DOMINANT COST (Anak, 2026-09-20). This
  work calls NO model — it appends one row over 443 — so its cost is AWS
  invocations and AWS can bill them. Anything whose dominant cost is model
  tokens belongs on the native Anthropic scheduler instead, where the tokens
  bill directly rather than through a middleman.

  SHAPE COPIED FROM real-estate-bot-keepwarm-dev, which Anak pointed at: an
  EventBridge rule on a rate() schedule, a Lambda target, and a JSON input
  carrying a DISCRIMINATOR so one function can serve several triggers. Ours
  reads `source` for the same reason.

  It holds NO AWS permissions beyond writing its own logs. The record is
  reached with the publishable-grade OPS_REST_KEY, which can append and cannot
  read what it is not cleared for.
*/
import { createHash } from "node:crypto";

/* ref_hash is NOT optional when ref is set — 0003 carries a CHECK tying them
   together, and scripts/record.mjs computes it the same way. A null here
   returns 23514, which reads as a mysterious 400 from the Lambda side. */
const refHash = (ref) => ref ? createHash("sha256").update(ref).digest("hex").slice(0, 16) : null;

/*
  THE ORPHAN CHECK — the checker that does not share fate with the checked.

  Anak, 2026-09-20: "if X dissolves, the thing that checks it cannot dissolve,
  otherwise it does not hold the property it is supposed to have." A checker
  sharing a mortality span with the checked is not a failing checker; it stops
  being one. Twice that day a recon agent died with a codespace recycle and
  nothing reported it — because the launcher, the unit and the observer were
  one process.

  scripts/agents.mjs now writes STARTED/FINISHED rows to the shared record. An
  orphan is a STARTED with no FINISHED after a grace window: the unit's body
  died mid-flight. This runs in Lambda, so it survives exactly the event it
  exists to detect.

  It REPORTS and never reaps. A finding is appended to the record; deciding
  what to do about a dead run is a person's, and an automatic retry would
  spend money on a judgement nobody made.
*/
const QUEUE_AGE_HOURS = 6;

/* ---- inlined from scripts/lib/queue.mjs ---------------------------------
   A Lambda zip carries no repo, so the pure logic is copied rather than
   imported. It is COPIED, not re-derived: scripts/queue-checks.mjs is the
   fixture suite for this exact code, and a drift between the two is a real
   defect rather than a style question. If this diverges, the suite is the
   authority. ---------------------------------------------------------- */


/** QUEUED <id> · needs=<blocker> · blocks=<id,id> · <what> */
const QUEUED = /^QUEUED (\S+)(?:\s+·\s+needs=(\S*))?(?:\s+·\s+blocks=(\S*))?(?:\s+·\s+(.*))?$/;
const RESOLVED = /^RESOLVED (\S+)(?:\s+·\s+(.*))?$/;

function parseQueue(rows) {
  const items = new Map();
  for (const r of rows) {
    const body = String(r.body ?? "");
    let m = body.match(QUEUED);
    if (m) {
      items.set(m[1], {
        id: m[1],
        needs: (m[2] || "").split(",").filter(Boolean),
        blocks: (m[3] || "").split(",").filter(Boolean),
        what: m[4] ?? "",
        at: r.at, seq: r.seq, resolved: false, resolution: null,
      });
      continue;
    }
    m = body.match(RESOLVED);
    if (m && items.has(m[1])) {
      const it = items.get(m[1]);
      it.resolved = true; it.resolution = m[2] ?? ""; it.resolvedAt = r.at;
    }
  }
  return [...items.values()];
}

/*
  TOC ORDERING. An item's weight is how much work is waiting behind it —
  transitively, because a chain of two is a longer stall than a fan of one.
  The constraint is whatever the most work is queued behind, and elevating it
  is the only move that shortens the whole line.

  Ties break on AGE, oldest first: two items blocking equal work are separated
  by how long they have already cost.
*/
function tocOrder(items) {
  const open = items.filter((i) => !i.resolved);
  const byId = Object.fromEntries(open.map((i) => [i.id, i]));

  const behind = (id, seen = new Set()) => {
    if (seen.has(id)) return 0;          // a cycle contributes once, not forever
    seen.add(id);
    const it = byId[id];
    if (!it) return 0;
    let n = 0;
    for (const b of it.blocks) { n += 1 + behind(b, seen); }
    return n;
  };

  return open
    .map((i) => ({ ...i, weight: behind(i.id) }))
    .sort((a, b) => b.weight - a.weight || Date.parse(a.at) - Date.parse(b.at));
}

/** Items open longer than `hours` — what the cadence reports instead of a person remembering. */
function agedItems(items, hours, now = Date.now()) {
  return tocOrder(items).filter((i) => now - Date.parse(i.at) > hours * 3600e3);
}

const GRACE_MIN = 45;

/* One append path for both the beat and the orphan finding — a second copy is
   a second place for the kb_complete constraint to be got wrong. */
const append = async (REST, KEY, { kind, actor, ref, body, payload }) => {
  const r = await fetch(`${REST}/rest/v1/rpc/record_append`, {
    method: "POST",
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      p_event_id: crypto.randomUUID(), p_at: new Date().toISOString(),
      p_body: body, p_actor: actor, p_trust: "system", p_channel: "app",
      p_kind: kind, p_payload: payload ?? {}, p_ref: ref,
      p_ref_hash: refHash(ref), p_prev_seq: null, p_sensitivity: 0,
      p_engine: "none", p_kb: { state: "checker-only" },
    }),
  });
  if (!r.ok) throw new Error(`append ${r.status}: ${(await r.text()).slice(0, 200)}`);
};

const readRecord = async (REST, KEY) => {
  const r = await fetch(`${REST}/rest/v1/rpc/record_read`, {
    method: "POST",
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ p_after: 0, p_limit: 2000 }),
  });
  if (!r.ok) throw new Error(`record_read ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
};

const findOrphans = (rows) => {
  const runs = new Map();
  for (const row of rows) {
    const ref = String(row.ref ?? "");
    if (!ref.startsWith("unit-run:")) continue;
    const id = ref.slice("unit-run:".length);
    const body = String(row.body ?? "");
    const cur = runs.get(id) ?? { id, started: null, finished: null, reported: false };
    if (body.startsWith("STARTED")) cur.started = row.at;
    if (body.startsWith("FINISHED")) cur.finished = row.at;
    /* A previous orphan finding closes the case — report once, not every 5min. */
    if (body.startsWith("ORPHAN")) cur.reported = true;
    runs.set(id, cur);
  }
  const cutoff = Date.now() - GRACE_MIN * 60000;
  return [...runs.values()].filter((r) =>
    r.started && !r.finished && !r.reported && new Date(r.started).getTime() < cutoff);
};

export const handler = async (event) => {
  const source = event?.source ?? "beat";
  const REST = process.env.OPS_REST_URL;
  const KEY = process.env.OPS_REST_KEY;
  if (!REST || !KEY) {
    /* Refuse by NAME. "misconfigured" sends someone to check both. */
    const missing = [!REST && "OPS_REST_URL", !KEY && "OPS_REST_KEY"].filter(Boolean);
    console.error(`REFUSED: ${missing.join(" and ")} not set`);
    return { ok: false, refused: missing };
  }

  /*
    source=queue: age the standing queue and report the constraint.

    Anak, 2026-09-20: "queued, not running" must not mean asking the same thing
    repeatedly in the main thread — the queue should hold the pressure. This
    runs off-box on a clock, finds items open past a threshold, and appends ONE
    row naming the constraint by Theory of Constraints weight: whatever has the
    most work blocked behind it.

    It reports the TOP item only. A cadence that lists the whole queue every
    hour is a cadence that gets muted, and muting is how a signal dies.
  */
  if (source === "queue") {
    const rows = await readRecord(REST, KEY);
    const items = parseQueue(rows);
    const stale = agedItems(items, QUEUE_AGE_HOURS, Date.now());
    if (!stale.length) { console.log("queue: nothing aged"); return { ok: true, aged: 0 }; }
    const top = stale[0];
    const hrs = ((Date.now() - Date.parse(top.at)) / 3600e3).toFixed(1);
    /* Report once per constraint per window — a prior row closes the case, the
       same idempotence the orphan check uses. */
    const already = rows.some((r) => String(r.ref) === `queue-aged:${top.id}`
      && Date.now() - Date.parse(r.at) < QUEUE_AGE_HOURS * 3600e3);
    if (already) { console.log(`queue: ${top.id} already reported this window`); return { ok: true, aged: stale.length, reported: 0 }; }
    await append(REST, KEY, {
      kind: "signal", actor: "queue@aws-lambda", ref: `queue-aged:${top.id}`,
      body: `QUEUE CONSTRAINT ${top.id} · open ${hrs}h · ${top.weight} item(s) blocked behind it · ${top.what}`,
      payload: { id: top.id, hours: Number(hrs), weight: top.weight, aged_total: stale.length },
    });
    console.log(`queue constraint reported: ${top.id} (${hrs}h, weight ${top.weight})`);
    return { ok: true, aged: stale.length, reported: 1 };
  }

  /* source=units: check for units whose body died mid-flight, and say so. */
  if (source === "units") {
    const rows = await readRecord(REST, KEY);
    const orphans = findOrphans(rows);
    if (!orphans.length) { console.log("no orphaned unit runs"); return { ok: true, orphans: 0 }; }
    for (const o of orphans) {
      const mins = Math.round((Date.now() - new Date(o.started).getTime()) / 60000);
      await append(REST, KEY, {
        kind: "casualty", actor: "checker@aws-lambda", ref: `unit-run:${o.id}`,
        body: `ORPHAN unit ${o.id} · STARTED ${o.started} · no FINISHED after ${mins}min ` +
              `(grace ${GRACE_MIN}) — its body died mid-flight. Reported, not reaped.`,
        payload: { unit: o.id, started: o.started, minutes: mins },
      });
      console.log(`orphan reported: ${o.id} (${mins}min)`);
    }
    return { ok: true, orphans: orphans.length };
  }

  const body = {
    p_event_id: crypto.randomUUID(),
    p_at: new Date().toISOString(),
    p_body: `beat aws-lambda · source=${source} · region=${process.env.AWS_REGION ?? "unknown"}`,
    p_actor: "dispatcher@aws-lambda",
    p_trust: "system",
    p_channel: "telegram",
    p_kind: "beat",
    p_payload: { source, venue: "aws-lambda" },
    p_ref: "dispatcher:aws-lambda",
    p_ref_hash: refHash("dispatcher:aws-lambda"),
    p_prev_seq: null,
    p_sensitivity: 0,
    p_engine: "none",
    /* kb must carry `state`, or all four of vocabulary/law/procedure/lessons —
       0003's record_events_kb_complete. An empty object satisfies neither and
       returns 23514, which surfaces at the Lambda as a bare 400. A body on the
       fleet declares what knowledge it is carrying; this one carries none
       beyond knowing it is a beat, and says so rather than claiming more. */
    p_kb: { state: "beat-only" },
  };

  const r = await fetch(`${REST}/rest/v1/rpc/record_append`, {
    method: "POST",
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) { console.error(`record_append ${r.status}: ${text.slice(0, 300)}`); return { ok: false, status: r.status }; }
  console.log(`beat appended: ${text.slice(0, 160)}`);
  return { ok: true };
};
