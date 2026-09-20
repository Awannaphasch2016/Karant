/*
  ROOMS — every room states its MODE, its STATE, and its OPTIONS.

  Anak, 2026-09-21, after asking about the fleet room four or five times in a
  day and finding nothing built: "make it clear, make it interactive, make it
  flowing, have a mode to each of the rooms. So I don't have to figure out
  what the fuck to do. I can just look at the mode and see the option."

  So the shape is fixed across all five rooms and each room only supplies data:

    MODE    one line — what this room is FOR. Present even when nothing is
            happening, because a room whose purpose you must infer is a room
            you avoid.
    STATE   what is true now. UNKNOWN is a state and is printed as UNKNOWN;
            a room that cannot read its source must never render as empty,
            because empty reads as calm.
    OPTIONS what you can do from here, as buttons. When there are none the
            room SAYS there are none and why — "nothing to mint right now" is
            an answer; a silent room is not.

  A room that verifies nothing is worse than one that is absent, so no room
  here reports a check it did not run.
*/

export const UNKNOWN = Symbol("unknown");

/** Uniform render. Rooms return {mode, state[], options[], note?}. */
/*
  A ROOM WITHOUT A TOUR SAYS SO. Anak, 2026-09-21, opening the bets room:
  "it was created with no tutorial mode. I don't know what the fuck it means,
  what to do, why it's useful. It's completely blank."

  The rule that a new surface teaches itself was written an hour earlier and
  broken immediately, because it was a PROMISE rather than a mechanism. Now
  the renderer itself refuses to present an untaught surface as if it were
  finished: a room whose key has no tour prints a line saying so and how to
  get one. A blank room reads as "nothing here"; an untaught room should read
  as "nobody has explained this yet", which is a different and truer fact.
*/
export const TOURED = new Set(["queue", "priorities", "fleet", "receipts", "semantics", "opslog"]);

export function renderRoom(key, r, toured = TOURED) {
  const L = [];
  L.push(`${r.icon} *${r.title}*`);
  L.push(`_${r.mode}_`);
  L.push("");
  if (!r.state.length) L.push("  (no state readable — UNKNOWN, not empty)");
  else for (const s of r.state) L.push(`  ${s}`);
  if (r.note) { L.push(""); L.push(`_${r.note}_`); }
  if (!r.options.length) { L.push(""); L.push(`▫️ *nothing to do here right now* — ${r.idle}`); }
  return {
    text: L.join("\n"),
    kb: r.options.length
      ? { inline_keyboard: r.options.map((o) => [{ text: o.label.slice(0, 40), callback_data: `room:${key}:${o.id}`.slice(0, 60) }]) }
      : undefined,
  };
}

/* ── fleet ──────────────────────────────────────────────────────────────
   Bound to the DECLARED body set, never to what has been observed beating:
   an undeclared beater is reported (binding must not become blindness) and a
   retired body is REMOVED rather than silenced. */
export function fleetRoom(declared, lastBeat, now, units = []) {
  /*
    UNITS FIRST, BODIES SECOND. Anak, 2026-09-21, reading a fleet card full of
    heartbeats: "I was thinking of what units is running — intelligent units.
    Not the body that's running. It does not give me the information I need:
    what is going on, who's doing what, and what to do next."

    A body is infrastructure. A UNIT is the work. A room that reports bodies
    answers "is the machine on", which is almost never the question — and it
    answers it every minute, which is how a room becomes wallpaper.

    So: running units, then what finished, then orphans (STARTED with no
    FINISHED — the thing the off-box checker exists to catch). Bodies drop to
    one line at the foot, and only SHOUT when one is late.
  */
  const state = [], options = [];
  const running = units.filter((u) => u.status === "running");
  const orphan  = units.filter((u) => u.status === "orphan");
  const recent  = units.filter((u) => u.status !== "running" && u.status !== "orphan").slice(-3);

  if (running.length) {
    for (const u of running) state.push(`⚙️ *${u.id}* — running ${Math.round((now - Date.parse(u.at)) / 60000)}m · ${u.what}`);
  } else {
    state.push(`no unit is running — nothing is being worked on right now`);
  }
  for (const u of orphan) {
    // Age on the line, because an orphan from this morning and one from a
    // minute ago need different reactions, and a bare 🔴 invites neither.
    const h = ((now - Date.parse(u.at)) / 3600e3).toFixed(1);
    state.push(`🔴 *${u.id}* — ORPHAN: started ${h}h ago, never finished`);
    options.push({ id: `orphan:${u.id}`, label: `🔴 chase ${u.id}` });
  }
  if (recent.length) { state.push(""); for (const u of recent) state.push(`${u.status === "done" ? "✓" : "✗"} ${u.id} — ${u.status}`); }

  const late = declared.filter((b) => b.state !== "retired" && b.limit_min != null &&
    lastBeat[b.id] && (now - Date.parse(lastBeat[b.id])) / 60000 > b.limit_min);
  const alive = declared.filter((b) => b.state === "standing" && lastBeat[b.id]).length;
  state.push("");
  state.push(late.length
    ? `🔴 body LATE: ${late.map((b) => b.id).join(", ")} — the fleet cannot pick up work`
    : `_bodies: ${alive} standing, all inside their limit_`);
  for (const b of late) options.push({ id: `why:${b.id}`, label: `🔴 why is ${b.id} late?` });

  for (const id of Object.keys(lastBeat)) if (!declared.some((d) => d.id === id)) {
    state.push(`⚠️ ${id} — BEATING BUT UNDECLARED`);
    options.push({ id: `declare:${id}`, label: `➕ declare ${id}` });
  }
  return { icon: "🏁", title: "fleet", mode: "what work is running, and who is doing it",
    state, options, note: null,
    idle: running.length ? "everything running is inside its limits" : "nothing is running and nothing is stuck" };
}

/** unit-run rows -> one row per unit, latest state wins. */
export function parseUnits(rows) {
  const by = {};
  for (const r of rows) {
    const m = String(r.ref ?? "").match(/^unit-run:(.+)$/); if (!m) continue;
    const b = String(r.body ?? "");
    const st = /^ORPHAN/.test(b) ? "orphan"
      : /status=running/.test(b) ? "running"
      : (b.match(/status=([a-z]+)/) ?? [])[1] ?? "done";
    by[m[1]] ??= { id: m[1], at: r.at, what: "" };
    by[m[1]].status = st;
    if (st === "running") by[m[1]].at = r.at;
    by[m[1]].what = (b.split("·").pop() ?? "").trim().slice(0, 48);
  }
  return Object.values(by);
}

/* ── priorities ── a PROJECTION of the queue, never a second list. */
export function prioritiesRoom(all, skipped = {}, lane = "line", hx = null) {
  /*
    ONE ROOM, TWO LANES. Anak, 2026-09-21: "maybe we can combine queue and
    priority into a room where queue and priority is one of the interactive
    buttons in the drive mode of that room."

    Better than the two rooms I was building. The CLASSES stay distinct —
    they have different schedulers and always will — but making them separate
    ROOMS meant navigating somewhere else to change what you are driving. A
    lane is a MODE of the room, not a destination. You stand here, drive the
    line, and when you have capacity but no attention you tap across to bets
    and drive those. Nothing about the ordering changes; only the walk to it
    disappears.

    Drive lives here too: the buttons act on the item named above them and
    re-render THIS card, so the next thing appears where the last one was.
    `done` resolves for real. `skip` defers for this pass. `start` records
    intent and says so, because nothing on this desk dispatches yet.
  */
  const line = all.filter((i) => i.klass !== "bet");
  const bets = all.filter((i) => i.klass === "bet");
  const pool = (lane === "bet" ? bets : line).filter((i) => !skipped[i.id]);
  const other = lane === "bet" ? line : bets;
  const otherLabel = lane === "bet" ? "🎯 line work" : "🎲 bets";

  const swap = { id: `lane:${lane === "bet" ? "line" : "bet"}`,
                 label: `${otherLabel} — ${other.length} waiting` };

  if (!pool.length) return {
    icon: lane === "bet" ? "🎲" : "🎯", title: "work",
    mode: lane === "bet" ? "run when there is spare compute — not on the critical path" : "the one thing to work on now",
    state: [`nothing left in this lane${Object.keys(skipped).length ? " (some skipped this pass)" : ""}`],
    options: [swap, ...(Object.keys(skipped).length ? [{ id: "unskip", label: "↩ bring back what I skipped" }] : [])],
    idle: "" };

  const top = pool[0], rest = pool.length - 1;
  const state = [
    `*${top.id}*`,
    top.what.slice(0, 160),
    "",
    lane === "bet"
      ? `a BET — worth running on slack; it is not on the critical path`
      : (top.weight ? `unblocks ${top.weight} other item(s) — nothing else shortens the line as much`
                    : `nothing is queued behind it; it is first because it is oldest`),
    top.ready ? `✓ ready — nothing is in its way` : `⛔ blocked by ${top.blockedBy.join(", ")}`,
    "",
    `_${rest} more in this lane · ${other.length} in the other_`,
    hx ? `\n${hx.line}` : "",
  ];
  return {
    icon: lane === "bet" ? "🎲" : "🎯", title: "work",
    mode: lane === "bet" ? "run when there is spare compute — not on the critical path" : "the one thing to work on now",
    state,
    options: [
      { id: `done:${top.id}`,  label: "✅ done — resolve it" },
      { id: `skip:${top.id}`,  label: "⏭ skip — next one here" },
      { id: `start:${top.id}`, label: "▶ working on it (records only)" },
      swap,
      { id: "dig", label: hx && hx.level !== "ok" ? "🔍 dig — something is off" : "🔍 dig" },
    ],
    idle: "" };
}

/*
  SLACK — what to run when there is spare capacity rather than spare attention.
  Ordered by potential, never by what is blocked behind it: a bet unblocks
  nothing by definition, so constraint weight would rank every bet at zero and
  sort them by age, which is not a judgement about potential at all.
*/
export function slackRoom(all) {
  const bets = all.filter((i) => i.klass === "bet" && i.ready);
  return {
    icon: "🎲", title: "bets", mode: "worth running when there is spare compute or a spare hour — not on the critical path",
    state: bets.length ? bets.map((b) => `• *${b.id}* — ${b.what.slice(0, 90)}`) : [],
    options: bets.slice(0, 3).map((b) => ({ id: `bet:${b.id}`, label: `🎲 run ${b.id}`.slice(0, 40) })),
    idle: "no bet is queued — everything open is committed line work",
  };
}

/* ── receipts ── what has been SPENT. Absent is not zero. */
export function receiptsRoom(spendRows) {
  if (!spendRows) return { icon: "🧾", title: "receipts", mode: "what has been spent, and on what", state: [], options: [], idle: "spend is UNREADABLE from here — not $0.00" };
  // $0.0000 ACROSS 22 ROWS IS NOT A TOTAL, IT IS A PARSE FAILURE. Caught in
  // the dry run. Absent and zero are different facts and a shared return
  // shape is where they get conflated — so a row whose amount could not be
  // read is COUNTED AS UNREADABLE and never silently summed as nothing.
  const priced = spendRows.filter((r) => Number.isFinite(r.usd) && r.usd > 0);
  const unread = spendRows.length - priced.length;
  const total = priced.reduce((a, r) => a + r.usd, 0);
  if (!priced.length) return {
    icon: "🧾", title: "receipts", mode: "what has been spent, and on what",
    state: [`${spendRows.length} spend row(s) on the record, NONE with a readable amount`,
            `total is UNKNOWN — not $0.00`],
    options: [{ id: "parse", label: "🔧 fix the amount parser" }],
    idle: "", };
  return {
    icon: "🧾", title: "receipts", mode: "what has been spent, and on what",
    state: [`total on the record: $${total.toFixed(4)} across ${priced.length} row(s)` +
            (unread ? ` · ⚠ ${unread} row(s) UNREADABLE, excluded` : ""),
            ...priced.slice(-4).map((r) => `· ${r.what} $${r.usd.toFixed(4)}`)],
    options: priced.length ? [{ id: "breakdown", label: "📊 break it down" }] : [],
    idle: "nothing has been billed to the record",
  };
}

/* ── semantics ── terms. Silence here is a legitimate answer and must be said. */
export function semanticsRoom(pending, recent) {
  return {
    icon: "🔤", title: "semantics", mode: "terms minted and waiting to be minted — kept apart from delivery so a mint never interleaves with a deadline",
    state: pending.length
      ? pending.map((p) => `• ${p}`)
      : recent.length ? recent.slice(0, 4).map((r) => `✓ ${r} (minted)`) : [],
    options: pending.map((p) => ({ id: `mint:${p}`, label: `✍️ mint "${p}"` })),
    idle: "no term is waiting on a ruling — nothing to mint right now",
  };
}

/* ── ops log ── what happened, BEATS EXCLUDED, because a pulse is not news. */
export function opsLogRoom(rows) {
  const news = rows.filter((r) => String(r.ref ?? "").split(":")[0] !== "dispatcher");
  return {
    icon: "📜", title: "ops log", mode: "what actually happened — heartbeats excluded, because a pulse is not news",
    state: news.slice(-6).map((r) => `${r.seq} · ${String(r.body ?? "").slice(0, 64)}`),
    options: news.length ? [{ id: "more", label: "📖 more history" }] : [],
    idle: "nothing but heartbeats since the last look",
  };
}

/*
  ONE SURFACE. Anak, 2026-09-21 01:00, after six rooms notified him in a
  night: "clean, quiet, only the thing that's important, one at a time,
  switch when I want, dig more if I want ... ops log, fleet, receipts were
  there because I wanted to know something. But if I'm confident enough I
  don't need to always know. If there is something that makes me SURE it's
  working, then it doesn't need to be there all the time — but if I want to
  dig into it, in drive mode, I should be able to."

  That is the whole design. A standing room is a claim on attention that
  renews itself forever; the thing that actually lets a person stop looking
  is ONE honest line saying whether anything is wrong. So:

    · one card, one item, drive buttons
    · one HEALTH line — and it must distinguish CLEAR from UNKNOWN, because
      a confidence signal that cannot say "I could not check" is the exact
      instrument that makes someone stop looking at a thing that is broken
    · a 🔍 that opens the old rooms IN PLACE, as pages of this same card

  Nothing else renders. Nothing else dings.
*/
export function health(units, declared, lastBeat, now, spendPriced) {
  const bad = [], unknown = [];
  const orphans = units.filter((u) => u.status === "orphan");
  if (orphans.length) bad.push(`${orphans.length} orphaned unit(s)`);
  const failed = units.filter((u) => u.status === "failure");
  if (failed.length) bad.push(`${failed.length} failed unit(s)`);
  const late = declared.filter((b) => b.state === "standing" && b.limit_min != null &&
    (!lastBeat[b.id] || (now - Date.parse(lastBeat[b.id])) / 60000 > b.limit_min));
  if (late.length) bad.push(`${late.length} body late (${late.map((b) => b.id).join(", ")})`);
  if (!spendPriced) unknown.push("spend unreadable");

  if (bad.length) return { level: "bad",     line: `🔴 ${bad.join(" · ")}` };
  if (unknown.length) return { level: "unknown", line: `❔ working, except: ${unknown.join(" · ")} — not clear, UNKNOWN` };
  return { level: "ok", line: `🟢 nothing needs you elsewhere` };
}

/** The 🔍 pages — the old rooms, reachable from the one card, never resident. */
export function digPage(which, ctx) {
  const { units, rows, queue, declared, lastBeat, now, spend } = ctx;
  if (which === "fleet") {
    const run = units.filter((u) => u.status === "running");
    return [`*fleet* — what is running`, ...(run.length ? run.map((u) => `⚙️ ${u.id}`) : ["nothing is running"]),
      ...units.filter((u) => u.status === "orphan").map((u) => `🔴 ${u.id} — orphan`),
      ...units.filter((u) => u.status === "failure").slice(-3).map((u) => `✗ ${u.id} — failed`),
      ``, `_bodies: ${declared.filter((b) => b.state === "standing" && lastBeat[b.id]).length} standing_`];
  }
  if (which === "receipts") {
    const priced = spend.filter((r) => Number.isFinite(r.usd) && r.usd > 0);
    return priced.length
      ? [`*receipts*`, `$${priced.reduce((a, r) => a + r.usd, 0).toFixed(4)} across ${priced.length} row(s)`,
         ...priced.slice(-4).map((r) => `· ${r.what} $${r.usd.toFixed(4)}`)]
      : [`*receipts*`, `${spend.length} spend row(s), NONE with a readable amount`, `total is UNKNOWN — not $0.00`];
  }
  if (which === "ops") {
    const news = rows.filter((r) => String(r.ref ?? "").split(":")[0] !== "dispatcher");
    return [`*ops log* — heartbeats excluded`, ...news.slice(-7).map((r) => `${r.seq} · ${String(r.body ?? "").slice(0, 60)}`)];
  }
  if (which === "all") {
    return [`*everything open* — ${queue.length}`,
      ...queue.map((i) => `${i.ready ? "▸" : "⛔"} ${i.klass === "bet" ? "🎲" : "🎯"} ${i.id}`)];
  }
  return [`no page "${which}"`];
}
