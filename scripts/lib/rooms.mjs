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
export function fleetRoom(declared, lastBeat, now) {
  const state = [], options = [];
  for (const b of declared) {
    const t = lastBeat[b.id];
    if (b.state === "retired") continue;
    if (!t) { state.push(`❔ ${b.id} — declared, never seen`); continue; }
    const mins = Math.round((now - Date.parse(t)) / 60000);
    // AN EPHEMERAL BODY THAT FINISHED IS NOT ALIVE, AND MUST NOT RENDER AS
    // GREEN. Caught in the dry run: aws-fargate last beat 5795m ago showed
    // 🟢 because an ephemeral body carries no limit_min, so `late` was false
    // and absence of an alarm was drawn as health. It exited 0 on purpose —
    // that is a THIRD state, and collapsing it into either alive or late is
    // the false-calm failure the bound alarm exists against.
    if (b.state === "ephemeral" && b.limit_min == null) {
      state.push(`⚪ ${b.id} — ephemeral, last beat ${mins}m ago (finished by design; not watched)`);
      continue;
    }
    const late = b.limit_min != null && mins > b.limit_min;
    state.push(`${late ? "🔴" : "🟢"} ${b.id} — ${mins}m ago${late ? ` (limit ${b.limit_min}m)` : ""}`);
    if (late) options.push({ id: `why:${b.id}`, label: `🔴 why is ${b.id} late?` });
  }
  for (const id of Object.keys(lastBeat)) {
    if (!declared.some((d) => d.id === id)) {
      state.push(`⚠️ ${id} — BEATING BUT UNDECLARED`);
      options.push({ id: `declare:${id}`, label: `➕ declare ${id}` });
    }
  }
  const retired = declared.filter((b) => b.state === "retired").map((b) => b.id);
  return {
    icon: "🏁", title: "fleet", mode: "which bodies are alive, against the set that was DECLARED alive",
    state, options,
    note: retired.length ? `retired, so not checked: ${retired.join(", ")}` : null,
    idle: "every declared body is beating inside its limit",
  };
}

/* ── priorities ── a PROJECTION of the queue, never a second list. */
export function prioritiesRoom(items) {
  const top = items.slice(0, 5);
  return {
    icon: "🎯", title: "priorities", mode: "the queue in order of how much is blocked behind it — this is a view, not a second list",
    state: top.length
      ? top.map((i, n) => `${n === 0 ? "🔴" : `${n + 1}.`} ${i.id} — ${i.weight} behind${i.ready ? "" : ` · blocked by ${i.blockedBy.join(", ")}`}`)
      : [],
    options: top.length ? [{ id: "constraint", label: `▶ work the constraint: ${top[0].id}` }, { id: "full", label: "📋 the whole queue" }] : [],
    idle: "the queue is empty",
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
