/*
  The standing queue — DERIVED from the record, never stored as its own list.

  Anak, 2026-09-20: "queued, not running" must not mean asking him the same
  thing repeatedly in the main thread. The queue should hold the pressure so
  the conversation does not have to — age its own rows, and reorder by what is
  blocked behind, so the constraint elevates.

  MEASURED COST OF NOT HAVING IT, the same day: I asked for ANTHROPIC_API_KEY
  five times and then discovered we never needed it — Bedrock was the answer
  and I had built it that morning. A queue row carrying "blocked on: a model
  credential" would have been satisfied by the Bedrock switch automatically.
  Instead the ask was restated five times and was stale and wrong by the last.

  And the deeper loss: when the 21 transcripts died with a recycle, so did the
  KNOWLEDGE that scouting was owed. Nothing held "19 outstanding" — it lived
  in memory, and memory is not a queue.

  Rows, not a file: a queued item is a record row, readable by any body, and a
  resolution is a later row. Append-only, like everything else here.
*/

/** QUEUED <id> · needs=<blocker> · blocks=<id,id> · <what> */
export const QUEUED = /^QUEUED (\S+)(?:\s+·\s+needs=(\S*))?(?:\s+·\s+blocks=(\S*))?(?:\s+·\s+(.*))?$/;
export const RESOLVED = /^RESOLVED (\S+)(?:\s+·\s+(.*))?$/;

export function parseQueue(rows) {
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
export function tocOrder(items) {
  const open = items.filter((i) => !i.resolved);
  const byId = Object.fromEntries(open.map((i) => [i.id, i]));
  const everId = new Set(items.map((i) => i.id));

  /*
    A NEEDS-EDGE OUTLIVES ITS TARGET, AND THAT IS HOW A BLOCKER THAT STOPPED
    EXISTING KEEPS BLOCKING. Anak, 2026-09-20, reading the card: two items
    showed ⛔ "needs: model-cred" while model-cred had been resolved OBSOLETE
    at seq 573 hours earlier. `open` filtered the resolved ITEM and nothing
    filtered the resolved EDGE, so the queue reported a stall that no longer
    had a cause — the exact failure this queue was built against (a blocker
    asked for five times that turned out never to have been real).

    Two kinds of dead edge, and they are NOT the same fact:
      · `needs` a RESOLVED item  -> satisfied; the edge is gone, silently is fine
      · `needs` an id that NEVER existed -> a phantom. Surfaced as `phantomNeeds`,
        never silently dropped: an item waiting on something nobody ever queued
        is a mistake in the asking, and hiding it hides the mistake.
    Readiness is computed from `blockedBy` — live edges only — so a resolved
    blocker releases its dependants the moment it closes.
  */
  const live = (i) => {
    const blockedBy = i.needs.filter((n) => byId[n]);
    const phantomNeeds = i.needs.filter((n) => !everId.has(n));
    return { ...i, blockedBy, phantomNeeds, ready: blockedBy.length === 0 };
  };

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
    .map((i) => ({ ...live(i), weight: behind(i.id) }))
    .sort((a, b) => b.weight - a.weight || Date.parse(a.at) - Date.parse(b.at));
}

/** Items open longer than `hours` — what the cadence reports instead of a person remembering. */
export function aged(items, hours, now = Date.now()) {
  return tocOrder(items).filter((i) => now - Date.parse(i.at) > hours * 3600e3);
}
