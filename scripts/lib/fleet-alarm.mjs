/*
  The fleet alarm's DECISION, pure.

  Separated from the bot so it can be driven through the cases a live fleet
  almost never reaches — a retired body, a finished ephemeral task, a standing
  body that has never beaten once — without waiting days for reality to
  produce them. The bot keeps the sending; this keeps the judgement.

  The rule it encodes, after Anak's 2026-09-20 catch: a check is BOUND to a
  declared subject. It used to derive subjects from observation, so any actor
  that had ever beaten alarmed forever, and a body could not be retired.
*/

/**
 * @param decl  docs/agents/bodies.json
 * @param seen  { [bodyId]: lastBeatMs }
 * @param now   ms
 * @returns  [{ id, kind: "red"|"green"|"undeclared", detail }]
 */
export function alarmDecisions(decl, seen, now, alerted = {}, undeclared = {}) {
  const out = [];
  const byId = Object.fromEntries(decl.bodies.map((b) => [b.id, b]));

  for (const body of decl.bodies) {
    /* ONLY standing bodies can alarm. Ephemeral silence is the job finishing;
       retired silence is the decision holding. Neither is a fault. */
    if (body.state !== "standing") continue;
    const at = seen[body.id];
    const limit = body.limit_min ?? 40;
    /* A standing body that never beat is a fault AND a silent one — absence is
       an infinite gap, never a reason to skip the subject. */
    const gapMin = at ? (now - at) / 60000 : Infinity;
    const red = gapMin > limit;
    if (red && !alerted[body.id]) out.push({ id: body.id, kind: "red",
      detail: at ? `no beat for ${Math.round(gapMin)}min (limit ${limit})` : "NEVER beaten" });
    else if (!red && alerted[body.id]) out.push({ id: body.id, kind: "green", detail: "beating again" });
  }

  /* Binding must not become blindness. */
  for (const id of Object.keys(seen)) {
    if (byId[id] || undeclared[id]) continue;
    out.push({ id, kind: "undeclared", detail: "beating and in no declaration" });
  }
  return out;
}
