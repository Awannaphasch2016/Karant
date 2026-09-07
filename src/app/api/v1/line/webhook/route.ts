import { parseEvents, verifySignature } from "@/lib/line/webhook";

/**
 * POST /api/v1/line/webhook — LINE's inbound webhook, Phase 1: RECORD ONLY.
 *
 * ---------------------------------------------------------------------------
 * AUTH — signature, not bearer, and said out loud
 * ---------------------------------------------------------------------------
 * Every other route under /api/v1 authenticates through buildCtx() with a
 * bearer token. LINE cannot carry one: it signs the raw body with the channel
 * secret and sends `x-line-signature` (HMAC-SHA256, base64) — the same class
 * of machine-to-machine auth as api/ingest's OCR callback. The middleware
 * matcher already excludes all of api/v1, so NO middleware change was needed
 * for this route; it fails closed here instead:
 *   · LINE_CHANNEL_SECRET unset → 503, nothing verified, nothing recorded
 *   · signature absent or wrong → 401
 * The secret is read from the environment at request time and never logged.
 *
 * ---------------------------------------------------------------------------
 * PHASE 1 — the route SENDS NOTHING
 * ---------------------------------------------------------------------------
 * Events are recorded to the process log as one JSON line each (prefix
 * `LINE_EVENT`), with a follow event flagged loudly — a follow is how a
 * userId is captured, and in Phase 1 the log line is the only place it lands.
 * There is deliberately NO auto-reply: every outbound send is governed by the
 * per-send gate, and this route is not a gate. `pushText`/`replyText` exist
 * in src/lib/line/client.ts and are not imported here on purpose.
 *
 * NAMED PHASE-2 GAP: capture-to-durable-store. This repo's only writable
 * stores are Postgres (new table = out of scope for this phase) and R2
 * (artifact keys, wrong shape for an append log). Until Phase 2 adds a
 * migration-reviewed store, an event survives exactly as long as the
 * deployment's log retention — that is a known, stated limit, not an
 * oversight. Phase 2 also owes: gated reply flows and LIFF forms.
 */
export async function POST(request: Request) {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret) {
    // Refusal, reported — the variable is named, its value never is.
    console.error("LINE webhook refused: LINE_CHANNEL_SECRET is not set; nothing was verified or recorded.");
    return Response.json({ ok: false, error: "webhook not configured" }, { status: 503 });
  }

  // Raw body FIRST — the signature covers the bytes LINE sent, and parsing
  // before verifying would mean acting on an unauthenticated payload.
  const rawBody = await request.text();
  const signature = request.headers.get("x-line-signature");
  if (!verifySignature(rawBody, signature, secret)) {
    return Response.json({ ok: false, error: "bad signature" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    // Signed but unparseable should not happen; refuse rather than guess.
    return Response.json({ ok: false, error: "unparseable body" }, { status: 400 });
  }

  for (const event of parseEvents(body)) {
    // One JSON line per event — greppable, and the whole Phase-1 record.
    console.log(`LINE_EVENT ${JSON.stringify(event)}`);
    if (event.type === "follow") {
      // The prominent line: a follow is a userId captured. Phase 2 owes this a
      // durable store; until then this line IS the capture.
      console.log(`LINE_FOLLOW userId=${event.userId ?? "(absent)"} — new follower; durable capture is a named Phase-2 gap`);
    }
  }

  // 200 always after a verified parse: LINE retries non-2xx, and a retry of a
  // recorded event would only record it twice.
  return Response.json({ ok: true });
}
