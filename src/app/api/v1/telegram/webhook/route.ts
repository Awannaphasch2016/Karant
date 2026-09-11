import { verifyWebhookSecret, parseCommand, buildReply } from "@/lib/telegram/webhook";
import { sendReply } from "@/lib/telegram/send";

/**
 * POST /api/v1/telegram/webhook — the `/karantai` command.
 *
 * ---------------------------------------------------------------------------
 * AUTH — a shared secret, NOT a signature, and the difference is real
 * ---------------------------------------------------------------------------
 *
 * Every other route under /api/v1 authenticates through `buildCtx()` with a
 * bearer token. Telegram cannot carry one. It also does not sign the body the
 * way LINE does: it echoes back a secret YOU chose at `setWebhook` time, in
 * `X-Telegram-Bot-Api-Secret-Token`. So this route's strength is the strength
 * of that secret and nothing else — which is why `scripts/telegram-register.mjs`
 * generates one rather than inviting somebody to think of a word.
 *
 * The middleware matcher already excludes all of api/v1, so no middleware
 * change was needed. It fails closed here instead:
 *   · TELEGRAM_WEBHOOK_SECRET unset → 503, nothing parsed, nothing sent
 *   · header absent or wrong        → 401
 * Neither secret is ever logged.
 *
 * ---------------------------------------------------------------------------
 * IT ANSWERS 200 TO ALMOST EVERYTHING, ON PURPOSE
 * ---------------------------------------------------------------------------
 *
 * A non-2xx makes Telegram RETRY the same update on a backoff. So a sticker it
 * cannot parse, a command for another bot, or a send that failed all return
 * 200 with `{ok:true}` — otherwise a bot that trips over one message is handed
 * that message for hours, and posts its reply several times once the fault
 * clears. The only non-2xx answers are the two auth refusals above, where
 * retrying is exactly right: the request was not Telegram's.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT CANNOT DO
 * ---------------------------------------------------------------------------
 *
 * Reach the database. This route imports no Supabase client and no `Ctx`, and
 * `buildReply` takes neither — so no run title, project name or count can
 * travel into a channel that may hold two clients. The reply is a button.
 */
export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret) {
    console.error(
      "Telegram webhook refused: TELEGRAM_WEBHOOK_SECRET is not set; nothing was verified, parsed or sent.",
    );
    return Response.json({ ok: false, error: "webhook not configured" }, { status: 503 });
  }

  if (!verifyWebhookSecret(request.headers.get("x-telegram-bot-api-secret-token"), secret)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let update: unknown = null;
  try {
    update = await request.json();
  } catch {
    /* Telegram sent something unparseable. 200 so it is not re-sent for hours. */
    return Response.json({ ok: true, ignored: "unparseable" });
  }

  const cmd = parseCommand(update, process.env.TELEGRAM_BOT_USERNAME);
  if (!cmd) return Response.json({ ok: true, ignored: "not a command for this bot" });

  const reply = buildReply(cmd, process.env.TELEGRAM_APP_URL ?? "");
  if (!reply) return Response.json({ ok: true, ignored: "unknown command" });

  const outcome = await sendReply(reply, cmd.languageCode, process.env.TELEGRAM_BOT_TOKEN ?? "");
  if (!outcome.sent) {
    /* Reported, and still 200 — see the header. The reason names what failed;
       the token that would have authenticated it is never part of it. */
    console.error(`Telegram webhook: reply not sent — ${outcome.reason ?? "no reason given"}`);
  }
  return Response.json({ ok: true, sent: outcome.sent });
}
