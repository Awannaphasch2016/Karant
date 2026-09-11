/**
 * Point Telegram at this deployment's webhook — `setWebhook`, once.
 *
 * ---------------------------------------------------------------------------
 * WHY A SCRIPT AND NOT A LINE OF curl IN A README
 * ---------------------------------------------------------------------------
 *
 * The secret token is the ONLY thing standing between that route and anybody
 * who guesses the URL: Telegram does not sign the body, it echoes back a value
 * you chose. A README that says "pick a secret" gets a word somebody can
 * remember, and a curl line pasted into a terminal puts both the bot token and
 * the secret into shell history.
 *
 * So this generates 32 bytes from `randomBytes`, registers it, and prints the
 * variable to store — never the bot token, which is a path segment of every
 * Bot API URL and therefore the easiest credential in this product to leak
 * into a log.
 *
 * Usage:
 *   node --env-file-if-exists=.env.local scripts/telegram-register.mjs https://karant-ai.vercel.app
 *   node … scripts/telegram-register.mjs --show      # what is registered now
 *   node … scripts/telegram-register.mjs --delete    # stop delivery
 *
 * It REFUSES rather than guessing the origin: registering a webhook at the
 * wrong host silently sends every command to somebody else's deployment.
 */

import { randomBytes } from "node:crypto";

const API = "https://api.telegram.org";
const token = process.env.TELEGRAM_BOT_TOKEN?.trim();

if (!token) {
  console.error(
    "TELEGRAM_BOT_TOKEN is not set.\n" +
    "  Create a bot with @BotFather (/newbot); it replies with the token.\n" +
    "  Put it in .env.local or Doppler, then run this again.",
  );
  process.exit(2);
}

/** Never prints the token — only that a call was made and what came back. */
async function call(method, body) {
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    const why = json?.description ?? `HTTP ${res.status}`;
    throw new Error(`${method} refused: ${why}`);
  }
  return json.result;
}

const arg = process.argv[2];

try {
  if (arg === "--show") {
    const info = await call("getWebhookInfo");
    console.log("url                  :", info.url || "(none registered)");
    console.log("pending updates      :", info.pending_update_count ?? 0);
    console.log("has custom secret    :", info.has_custom_certificate === undefined ? "—" : "—");
    if (info.last_error_message) {
      console.log("LAST ERROR           :", info.last_error_date
        ? `${new Date(info.last_error_date * 1000).toISOString()} — ${info.last_error_message}`
        : info.last_error_message);
    }
    process.exit(0);
  }

  if (arg === "--delete") {
    await call("deleteWebhook", { drop_pending_updates: false });
    console.log("Webhook deleted. Telegram will stop delivering updates to this deployment.");
    console.log("Pending updates were KEPT — they arrive when a webhook is registered again.");
    process.exit(0);
  }

  if (!arg || !/^https:\/\/[^/]+$/.test(arg)) {
    console.error(
      "Give the ORIGIN to register, with no path and no trailing slash:\n" +
      "  node --env-file-if-exists=.env.local scripts/telegram-register.mjs https://karant-ai.vercel.app\n\n" +
      "Refusing to guess it. A webhook registered at the wrong host sends every\n" +
      "command in your channel to somebody else's deployment, and nothing here\n" +
      "would say so.",
    );
    process.exit(2);
  }

  /*
    An EXISTING secret is reused, so re-running this after a redeploy does not
    silently invalidate the one already in the environment — which would leave
    the route returning 401 to every real command while looking configured.
  */
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || randomBytes(32).toString("base64url");
  const reused = Boolean(process.env.TELEGRAM_WEBHOOK_SECRET?.trim());

  const url = `${arg}/api/v1/telegram/webhook`;
  await call("setWebhook", {
    url,
    secret_token: secret,
    /* Only what this bot acts on. Telegram sends everything otherwise, and a
       channel's whole message history is not ours to receive. */
    allowed_updates: ["message"],
  });

  console.log(`Webhook registered: ${url}`);
  console.log(`allowed_updates   : message only`);
  console.log("");
  if (reused) {
    console.log("Re-used the TELEGRAM_WEBHOOK_SECRET already in your environment.");
  } else {
    console.log("A new secret was generated. Store it BOTH where the app runs and in .env.local:");
    console.log("");
    console.log(`TELEGRAM_WEBHOOK_SECRET=${secret}`);
    console.log("");
    console.log("Until it is stored, the route answers 503 and nothing is verified or sent.");
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
