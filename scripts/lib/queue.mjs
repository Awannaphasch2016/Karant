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
export const QUEUED = /^QUEUED (\S+)(?:\s+·\s+needs=(\S*))?(?:\s+·\s+blocks=(\S*))?(?:\s+·\s+class=(\S*))?(?:\s+·\s+(.*))?$/;

/*
  TWO CLASSES, TWO SCHEDULERS. Anak, 2026-09-21, asking what I thought the
  difference was between the queue and priorities — and the honest answer was
  that in the code there was none: priorities was queue[0].

    line — committed work on the path to a deliverable. Ordered by CONSTRAINT:
           what unblocks the most. This is where a person drives.
    bet  — an experiment that is not a main task but could unlock capability.
           Ordered by POTENTIAL, and run on SLACK — spare time, spare compute.

  These are not urgency levels. They want different schedulers, and ranking
  them together is a category error: a bet losing to the constraint on weight
  was never competing for the same resource. In Theory of Constraints terms
  the non-constraint has idle capacity BY DESIGN, and spending it on
  speculative capability work is the correct use of it — not a distraction
  from the line. Default is `line`, because an unclassified item is committed
  until someone says otherwise; treating unknowns as optional is how work
  goes quiet.
*/
export const CLASSES = ["line", "bet"];

/*
  AN ITEM HAS FIVE STATES, NOT TWO. Anak, 2026-09-21 05:10, after pressing
  `do` and watching an identical card come back: "is it done? what is it
  doing? what is it running for? how long? I don't know nothing. Explain what
  is missing. Why can you not connect the concept, the logic, to the UI?"

  What was missing is upstream of the UI. The model had `open` and
  `resolved`, and `do` was added as a verb that maps to NEITHER — so pressing
  it could only write a log line and re-render the same card. An action that
  produces no state change is not an action, it is a receipt.

  THE RULE THAT FOLLOWS, and it is the answer to "what do you need so I do
  not have to tell you every time": name the state transition a control
  causes BEFORE adding the control, and check the surface renders every state
  in the model distinctly. A model that cannot represent the outcome makes
  the control decoration, and no visual algebra rescues that — the algebra
  encodes meanings, it does not supply them.

    queued -> doing(by, since) -> claimed(evidence) -> resolved
                                              \-> rejected -> queued
*/
export const STATES = ["queued", "doing", "claimed", "resolved", "rejected"];
export const DOING = /^DOING (\S+)(?:\s+·\s+by=(\S+))?/;
export const CLAIMED = /^CLAIM (\S+) done by (\S+)/;
export const REJECTED = /^(?:REJECTED|claim:rejected)\D*(\S+)/;
export const RESOLVED = /^RESOLVED (\S+)(?:\s+·\s+(.*))?$/;

export function parseQueue(rows) {
  const items = new Map();
  for (const r of rows) {
    const body = String(r.body ?? "");
    let m = body.match(QUEUED);
    if (m) {
      /*
        A RE-STATEMENT IS NOT A NEW ITEM. Learned by doing it wrong, 2026-09-21:
        re-appending six rows to set class=bet reset every age to 0.0h and
        replaced every description with the reclassification note. An
        append-only store has no UPDATE, so the parser must decide what a
        second QUEUED row MEANS — and it means "here is more about this item",
        never "this item is new". So `at` and `seq` stay at FIRST SIGHTING
        (age is how long it has waited, which a later edit cannot shorten),
        and every other field takes the newest NON-EMPTY value, so a row that
        mentions only class cannot erase a description.
      */
      const prev = items.get(m[1]);
      const needs = (m[2] || "").split(",").filter(Boolean);
      const blocks = (m[3] || "").split(",").filter(Boolean);
      items.set(m[1], {
        id: m[1],
        needs: needs.length ? needs : prev?.needs ?? [],
        blocks: blocks.length ? blocks : prev?.blocks ?? [],
        klass: CLASSES.includes(m[4]) ? m[4] : prev?.klass ?? "line",
        what: (m[5] ?? "").trim() || prev?.what || "",
        at: prev?.at ?? r.at, seq: prev?.seq ?? r.seq,
        state: prev?.state ?? "queued", by: prev?.by ?? null, since: prev?.since ?? null,
        resolved: false, resolution: null,
      });
      continue;
    }
    // RECLASS changes ONE field and asserts nothing else, so it can never
    // blank a description or restart a clock.
    m = body.match(/^RECLASS (\S+) · class=(\S+)/);
    if (m && items.has(m[1]) && CLASSES.includes(m[2])) { items.get(m[1]).klass = m[2]; continue; }
    // A state transition carries WHO and WHEN, because "in flight" with no
    // actor and no clock is the same non-answer the card was giving.
    m = body.match(DOING);
    if (m && items.has(m[1])) { const it = items.get(m[1]); it.state = "doing"; it.by = m[2] ?? "someone"; it.since = r.at; continue; }
    m = body.match(CLAIMED);
    if (m && items.has(m[1])) { const it = items.get(m[1]); it.state = "claimed"; it.by = m[2]; it.claimedAt = r.at; continue; }
    m = body.match(REJECTED);
    if (m && items.has(m[1])) { const it = items.get(m[1]); it.state = "queued"; it.rejectedAt = r.at; continue; }
    m = body.match(RESOLVED);
    if (m && items.has(m[1])) {
      const it = items.get(m[1]);
      it.resolved = true; it.state = "resolved"; it.resolution = m[2] ?? ""; it.resolvedAt = r.at;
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
