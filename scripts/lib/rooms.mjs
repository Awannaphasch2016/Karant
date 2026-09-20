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
export function renderRoom(key, r) {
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
export function prioritiesRoom(all) {
  // LINE WORK ONLY. A bet is not a lower priority — it is a different
  // scheduler, and showing it here would make it lose a race it never entered.
  const items = all.filter((i) => i.klass !== "bet");
  const bets = all.filter((i) => i.klass === "bet");
  /*
    THE ROOM THAT ANSWERS "WHAT DO I DO NOW". Anak, 2026-09-21: "the room I
    want to work on is priorities — that's the place where, what is the work
    do I do now?"

    So it does not list. A list is a menu, and a menu is a decision you have
    to make before you can start. It names ONE thing — the constraint — says
    what it unblocks, and offers the act. Everything else is a count, because
    knowing there are eight others is reassurance, and reading them is work.
  */
  if (!items.length) return { icon: "🎯", title: "priorities",
    mode: "the one thing to work on now", state: [], options: [], idle: "the queue is empty" };

  const top = items[0], rest = items.length - 1;
  const ready = items.filter((i) => i.ready).length;
  const state = [
    `*${top.id}*`,
    top.what.slice(0, 160),
    "",
    top.weight ? `unblocks ${top.weight} other item(s) — nothing else shortens the line as much` : `nothing is queued behind it; it is first because it is oldest`,
    top.ready ? `✓ ready — nothing is in its way` : `⛔ blocked by ${top.blockedBy.join(", ")} — that is the real constraint`,
    "",
    `_${rest} other line item(s) · ${ready} ready_`,
    bets.length ? `_${bets.length} bet(s) wait on SLACK, not on this — they are in the queue room_` : "",
  ];
  return { icon: "🎯", title: "priorities", mode: "the one thing to work on now",
    state,
    options: top.ready
      ? [{ id: `start:${top.id}`, label: `▶ start ${top.id}`.slice(0, 40) },
         { id: `defer:${top.id}`, label: "⏭ not this — show me the next" }]
      : [{ id: `start:${top.blockedBy[0]}`, label: `▶ clear ${top.blockedBy[0]}`.slice(0, 40) }],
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
