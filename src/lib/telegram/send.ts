import { translateWith } from "@/lib/i18n/dictionary";
import { asLocale } from "@/lib/i18n/config";
import type { TelegramReply } from "@/lib/telegram/webhook";

/**
 * The one outbound call to Telegram: `sendMessage`.
 *
 * Separate from `webhook.ts` for the reason `engine.ts` is separate from
 * `formats.ts` — that module is pure and can be asked questions by a check
 * suite; this one reads the environment and opens a socket, and can only be
 * stubbed.
 *
 * -----------------------------------------------------------------------------
 * IT TAKES A REPLY, NOT A STRING
 * -----------------------------------------------------------------------------
 *
 * The only way to reach this function is with a `TelegramReply`, which carries
 * message KEYS and a URL. There is no `sendText(chatId, whateverYouLike)`, and
 * that absence is deliberate: the moment one exists, the next person with a
 * helpful idea can post a run title into a channel that may hold two clients.
 * Translation happens here, from keys, at the edge.
 *
 * -----------------------------------------------------------------------------
 * A FAILURE HERE IS REPORTED AND SWALLOWED
 * -----------------------------------------------------------------------------
 *
 * The webhook must answer Telegram 200 even when the send fails. A non-2xx
 * makes Telegram RETRY the same update — so a bot that returns 500 because its
 * reply did not go out gets handed that update again, and again, and posts the
 * message several times once the fault clears.
 */

const API = "https://api.telegram.org";

export type SendOutcome = { sent: boolean; reason?: string };

export async function sendReply(
  reply: TelegramReply,
  languageCode: string | undefined,
  botToken: string,
): Promise<SendOutcome> {
  if (!botToken) return { sent: false, reason: "TELEGRAM_BOT_TOKEN is not set" };

  /*
    The reader's own Telegram language, narrowed to one this product has —
    `asLocale` falls back rather than trusting the header, so `de` becomes the
    default rather than a blank screen. A webhook carries no cookie, so the
    usual `getLocale()` has nothing to read.
  */
  const locale = asLocale(languageCode);
  const text = translateWith(locale, reply.textKey, reply.ok ? undefined : reply.vars);

  const body: Record<string, unknown> = {
    chat_id: reply.chatId,
    text,
    /* No parse_mode. The refusal echoes a string the person typed, and Markdown
       or HTML parsing would either break on their characters or interpret
       them — an unescaped `_` is enough to make Telegram reject the send. */
    disable_notification: true,
  };

  if (reply.ok) {
    body.reply_markup = {
      inline_keyboard: [[{ text: translateWith(locale, reply.buttonKey), url: reply.url }]],
    };
  }

  try {
    const res = await fetch(`${API}/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      /*
        The STATUS and Telegram's description, never the URL — the bot token is
        a path segment of every Bot API call, so logging the request line would
        put the credential in the log.
      */
      let described = "";
      try {
        const j: unknown = await res.json();
        const d = (j as { description?: unknown } | null)?.description;
        if (typeof d === "string") described = d;
      } catch { /* a non-JSON error body is not worth a second failure */ }
      return { sent: false, reason: `Telegram returned ${res.status}${described ? `: ${described}` : ""}` };
    }
    return { sent: true };
  } catch (e) {
    return { sent: false, reason: e instanceof Error ? e.message : String(e) };
  }
}
