/*
  driving — what the wheel is pointed at, for anything that interrupts.

  Anak, 2026-09-21 04:06: "I don't think drive mode and flow mode is syncing.
  Now I don't know what the fuck am I driving. I see done, skip, lane, dig —
  but the last thing I saw is 'the main thread is doing the work'. What am I
  supposed to do?"

  The wheel is PERMANENT and the card is NOT. Every alert — a verdict, a
  mistake, a hook — posts below the card and pushes it out of view, while the
  four buttons stay exactly where they were. So the controls remain and their
  SUBJECT disappears, and `done` becomes a button that resolves something
  invisible.

  A control whose subject can scroll away is not a control. Fixing the card's
  position is the wrong move — an interruption is allowed to be the last
  thing. What must travel with the interruption is the CONTEXT: every push
  ends by naming what the wheel currently acts on. One line, no extra
  message, no race with the render loop.

  UNKNOWN is printed as UNKNOWN. A wheel pointed at something unreadable is
  worse than one pointed at nothing, and guessing here would resolve the
  wrong item.
*/
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseQueue, tocOrder } from "./queue.mjs";

export function drivingLine() {
  let lane = "line", skipped = {};
  try {
    const st = JSON.parse(readFileSync("/tmp/claude-1000/-workspaces-karant/tgbot-state.json", "utf8"));
    lane = st.lane ?? "line"; skipped = st.roomSkip ?? {};
  } catch { /* state unreadable — the lane is a guess, so say so below */ }
  let items = [];
  try {
    const rows = JSON.parse(execFileSync("node", ["scripts/record.mjs", "read", "--json"],
      { encoding: "utf8", maxBuffer: 64e6, timeout: 25000 })).rows ?? [];
    items = tocOrder(parseQueue(rows));
  } catch {
    return "— you are driving: UNKNOWN (the queue is unreadable from here)";
  }
  const pool = items.filter((i) => (lane === "bet" ? i.klass === "bet" : i.klass !== "bet") && !skipped[i.id]);
  const top = pool[0];
  const laneName = lane === "bet" ? "bets" : "line work";
  return top
    ? `— the wheel is pointed at: ${top.id}  (${laneName}, ${pool.length - 1} behind it)\n  ✅ done asks before resolving ${top.id}. ⏭ skip moves past it.`
    : `— you are driving: nothing (${laneName} is empty)`;
}
