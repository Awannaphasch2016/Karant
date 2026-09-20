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

  /*
    THE GRAPH IS ONE GRAPH, WRITTEN FROM BOTH ENDS. Anak, 2026-09-20:
    factory-first-run sat at weight 0 while robert-accounting declared it
    needed it — because `behind` walked only explicit `blocks` edges and an
    item is far more often described by what IT waits on than by what waits
    on it. A dependency stated from the dependant's side was invisible to
    the ordering, so the queue mis-prioritised exactly the items a person had
    taken the trouble to connect. `needs` and `blocks` are the SAME edge seen
    from the two ends; the weight must see both.
  */
  const edges = {};
  for (const i of open) (edges[i.id] ??= new Set());
  for (const i of open) {
    for (const b of i.blocks) if (byId[b]) edges[i.id].add(b);
    for (const n of i.needs)  if (byId[n]) (edges[n] ??= new Set()).add(i.id);
  }

  const behind = (id, seen = new Set()) => {
    if (seen.has(id)) return 0;          // a cycle contributes once, not forever
    seen.add(id);
    if (!byId[id]) return 0;
    let n = 0;
    for (const b of edges[id] ?? []) { n += 1 + behind(b, seen); }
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

/*
  FLOW — the DELTA between two readings of the queue, as sentences.

  Anak, 2026-09-21, separating two ideas I had collapsed into one: drive mode
  is how MANY things are in front of you (one, zoomed, deal-and-next); flow
  mode is WHERE new things arrive (at the bottom, so reading is always
  downward). They are orthogonal — either can exist without the other.

  A pinned card edited in place is canonical but stays ABOVE the reader, so
  seeing what changed means scrolling up and re-reading everything to find
  the one line that moved. Flow posts only what MOVED, downward, in words.
  The card stays as the whole picture; this is the running account of it.

  Only real transitions are emitted. A re-render with nothing changed
  produces NOTHING — a feed that speaks every tick trains you to ignore it,
  which is the same death as a banner nobody reads.
*/
export function queueDelta(prev, next) {
  const out = [];
  const P = Object.fromEntries((prev ?? []).map((i) => [i.id, i]));
  const N = Object.fromEntries(next.map((i) => [i.id, i]));

  for (const i of next) if (!P[i.id]) out.push(`➕ *${i.id}* queued — ${i.what.slice(0, 80)}`);
  for (const i of prev ?? []) if (!N[i.id]) out.push(`✅ *${i.id}* resolved — left the queue`);

  for (const i of next) {
    const was = P[i.id]; if (!was) continue;
    if (!was.ready && i.ready) out.push(`▸ *${i.id}* is now READY — ${was.blockedBy.join(", ")} cleared`);
    if (was.ready && !i.ready) out.push(`⛔ *${i.id}* became BLOCKED — waiting on ${i.blockedBy.join(", ")}`);
    if (was.weight !== i.weight) out.push(`⚖ *${i.id}* now has ${i.weight} behind it (was ${was.weight})`);
  }
  // The constraint changing is the one fact that changes what to do next, so
  // it is said last and said plainly, even when the mover was reported above.
  const c0 = (prev ?? [])[0]?.id, c1 = next[0]?.id;
  if (c1 && c0 !== c1) out.push(`🔴 the constraint is now *${c1}* — ${next[0].weight} behind it`);
  return out;
}
