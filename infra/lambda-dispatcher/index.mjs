/*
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
