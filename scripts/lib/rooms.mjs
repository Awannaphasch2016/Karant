/*
  ROOMS — the one card, and the pages behind its 🔍.

  fleetRoom, receiptsRoom, semanticsRoom, opsLogRoom and slackRoom were
  DELETED 2026-09-21 rather than left unrendered. They became pages of
  digPage(), and desk-checks found what leaving them cost: seven buttons
  defined on cards nobody renders, each of which the coherence check had to
  report as recorded-only. Dead code with buttons is dead buttons.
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
  /*
    ONE ENCODING PER STATE, AND EVERY STATE RENDERS DISTINCTLY. The card used
    to draw `queued` and `doing` identically, so pressing `do` returned a card
    that looked exactly like the one before it. A surface that cannot show a
    transition makes the control that caused it invisible.
  */
  const MARK = { queued: "○", doing: "▶", claimed: "🧾", resolved: "●", rejected: "✗" };
  const mins = top.since ? Math.round((Date.now() - Date.parse(top.since)) / 60000) : null;
  const stateLine =
    top.state === "doing"   ? `${MARK.doing} IN FLIGHT — ${top.by} started it ${mins}m ago`
  : top.state === "claimed" ? `${MARK.claimed} CLAIMED done by ${top.by} — waiting on you to confirm`
  : top.state === "rejected"? `${MARK.rejected} you rejected the last claim — back to queued`
  :                           `${MARK.queued} not started`;
  const state = [
    `${MARK[top.state] ?? "○"} *${top.id}*`,
    stateLine,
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
      /*
        THE CONTROLS FOLLOW THE STATE. Offering "do" on an item already
        claimed done is the same class of defect as the card that never
        changed: a control whose availability ignores the model.
      */
      ...(top.state === "doing"
        ? [{ id: `stop:${top.id}`, label: `⏹ stop — ${top.by} has it, ${mins}m` }]
        : top.state === "claimed"
        ? [{ id: `confirm:${top.id}`, label: `✅ ${top.by} says done — confirm` },
           { id: `reject:${top.id}`,  label: "✗ not done — send it back" }]
        : [{ id: `start:${top.id}`, label: "▶ do — start it" }]),
      { id: `skip:${top.id}`,  label: "⏭ skip — next one here" },
      swap,
      { id: "dig", label: hx && hx.level !== "ok" ? "🔍 dig — something is off" : "🔍 dig" },
    ],
    idle: "" };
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
export function health(units, declared, lastBeat, now, spendPriced, verdicts = []) {
  const bad = [], unknown = [];
  /*
    A CHECKER'S VERDICT REACHES THE PERSON WITHOUT PASSING THROUGH THE AGENT
    IT IS ABOUT. Anak, 2026-09-21: "if the verifier warned you, it can also
    warn ME." Verdicts of FALSE and UNVERIFIABLE on user-facing claims are
    read straight off the record and put on the card. No summariser stands
    between the finding and the person, which is what let tonight's warnings
    die in an agent's own report of them.
  */
  /*
    ONE LINE PER CLAIM, NEWEST WINS, AND ONLY THE FIRST FEW. Anak's card at
    03:54 carried eight verdicts in one paragraph, two of them exact
    duplicates — because a failed delivery was retried and both rows
    survived, and because every verdict ever recorded was being rendered.
    A health line that becomes a paragraph is a health line nobody reads,
    which is the same decay as six rooms: correct, and therefore ignored.
    Deduped by claim, newest first, three shown, the rest counted.
  */
  const byClaim = new Map();
  for (const v of verdicts) {
    const m = v.match(/^VERDICT (FALSE|UNVERIFIABLE)[^·]*· claim: ([^·]+)/);
    if (m) byClaim.set(m[2].trim(), m[1]);        // later rows overwrite earlier
  }
  const loud = [...byClaim.entries()];
  for (const [claim, level] of loud.slice(0, 3)) bad.push(`${level}: ${claim.slice(0, 58)}`);
  if (loud.length > 3) bad.push(`+${loud.length - 3} more verdict(s) — 🔍 dig`);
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
    /*
      AGENTS ARE UNITS. Anak, 2026-09-21 04:35, looking at a fleet page that
      said "nothing is running" while three agents worked: "do you think this
      UI is for decorating or for the real work? Certain rooms, certain
      buttons are meant to be connected to what we are talking about AT ALL
      TIMES."

      The page read only `unit-run:` rows — GitHub Actions units — and the
      agent dispatch log built twenty minutes earlier was never connected to
      the one surface whose whole job is showing what runs. Data built,
      projection left stale. A surface that cannot see the work being done in
      front of it is decoration.
    */
    const disp = rows.filter((r) => String(r.ref ?? "").startsWith("agent:dispatch:"));
    const fin = rows.filter((r) => String(r.ref ?? "").startsWith("agent:finish:"));
    const finBy = {};
    for (const f of fin) { const t = String(f.ref).split(":")[2]; finBy[t] = (finBy[t] ?? 0) + 1; }
    const openBy = {};
    for (const d of disp) {
      const t = String(d.ref).split(":")[2];
      openBy[t] ??= [];
      openBy[t].push(d);
    }
    const liveAgents = [];
    for (const [t, ds] of Object.entries(openBy)) {
      const open = ds.slice((finBy[t] ?? 0));            // finishes retire the oldest dispatches
      for (const d of open) {
        const m = String(d.body ?? "").match(/"([^"]*)"/);
        /*
          AN IN-PROCESS AGENT IS NOT MULTI-MACHINE, AND THE SURFACE MUST NOT
          IMPLY IT IS. Anak, 2026-09-21 05:05: "where the fuck is this agent
          running? If it runs in the same session, how is it supposed to show
          the update across machines, or is it only working on one machine?"

          Only on one. Every agent launched tonight is a subagent of THIS
          session on THIS codespace: it dies when the box recycles, and no
          other machine can see it, reach it, or inherit it. The RECORD of
          the dispatch is multi-machine — the agent is not. Drawing both the
          same way makes the fleet honest about Postgres and dishonest about
          reality, which is the one thing this surface cannot afford.

          So the body is named. An off-box unit says where it ran; an
          in-process agent says it will not survive this box.
        */
        liveAgents.push(`🧠 ${t} — ${Math.round((now - Date.parse(d.at)) / 60000)}m · ${m ? m[1] : "?"}`);
        liveAgents.push(`     ⚠ in-process on codespace — dies with this session, invisible elsewhere`);
      }
    }
    const run = units.filter((u) => u.status === "running");
    return [`*fleet* — what is running`,
      ...liveAgents,
      ...run.map((u) => `⚙️ ${u.id}  (off-box — survives this box)`),
      ...(liveAgents.length + run.length === 0 ? ["nothing is running"] : []),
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
