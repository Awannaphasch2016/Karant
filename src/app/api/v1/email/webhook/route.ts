import { verifyWebhook, parseEvent } from "@/lib/email/webhook";

/**
 * POST /api/v1/email/webhook — what Resend says happened to each message. #175.
 *
 * Registered in Resend as https://karant-ai.vercel.app/api/v1/email/webhook.
 *
 * NOT BEARER-AUTHED, and the only way in is a valid Svix signature over the RAW
 * body under `RESEND_WEBHOOK_SECRET` (src/lib/email/webhook.ts says how).
 * `/api/v1` is the one middleware exclusion, so this route is reachable by
 * anyone who guesses the URL — which is why it verifies before it reads, and
 * refuses outright when it has no secret to verify with.
 *
 * -----------------------------------------------------------------------------
 * PHASE 1 RECORDS TO THE PROCESS LOG, EXACTLY LIKE THE LINE WEBHOOK
 * -----------------------------------------------------------------------------
 *
 * Each verified event becomes one `RESEND_EVENT {…}` line in the function logs:
 * type, Resend's message id, when, how many recipients, and the bounce class if
 * it bounced. NO recipient address and NO subject — an email address is
 * personal data, and a log is the wrong place to keep it.
 *
 * Durable storage is a named next step, not an omission. A webhook has no
 * signed-in user, `src/` may not hold the service-role key, and so writing a
 * row from here needs a decision about WHO the writer is — the same gap the
 * LINE webhook records against itself. Until then a repeated delivery of one
 * event is logged twice; `svix-id` is in every line so the two can be told apart.
 *
 * Imports NOTHING that can reach the database — `resend-checks` asserts it.
 */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    /* Refusal, reported — the variable is named, its value never is. */
    console.error("Resend webhook refused: RESEND_WEBHOOK_SECRET is not set; nothing was verified or recorded.");
    return Response.json({ ok: false, error: "webhook not configured" }, { status: 503 });
  }

  /* Raw body FIRST — the signature covers the bytes Resend sent, and parsing
     before verifying would mean acting on an unauthenticated payload. */
  const rawBody = await request.text();
  const headers = {
    id: request.headers.get("svix-id"),
    timestamp: request.headers.get("svix-timestamp"),
    signature: request.headers.get("svix-signature"),
  };
  const verdict = verifyWebhook(rawBody, headers, secret);
  if (!verdict.ok) {
    /* ONE answer whatever the reason, so the endpoint teaches a prober nothing;
       the reason goes to the log, where the person who owns the secret reads it.
       `bad-secret` means OUR setting is malformed, not the request. */
    console.error(`Resend webhook refused: ${verdict.reason} (svix-id ${headers.id ?? "absent"})`);
    return Response.json({ ok: false, error: "not verified" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    /* Signed but unparseable should not happen; refuse rather than guess. */
    return Response.json({ ok: false, error: "unparseable body" }, { status: 400 });
  }

  const event = parseEvent(body);
  if (!event) {
    return Response.json({ ok: false, error: "not an event" }, { status: 400 });
  }

  console.log(`RESEND_EVENT ${JSON.stringify({ svixId: headers.id, ...event })}`);

  /* 200 after a verified parse: Resend retries anything else, and a retry of a
     recorded event would only record it again. */
  return Response.json({ ok: true });
}
