/**
 * The `/karantai` command — PURE. No I/O, no env reads, no fetch, and NO
 * DATABASE, which is the point rather than a convenience.
 *
 * =============================================================================
 * A CHANNEL IS A ROOM, AND THIS BOT MUST NEVER SAY ANYTHING IN ONE
 * =============================================================================
 *
 * Karant's whole boundary is RLS: what a person may read is decided per
 * person, by the database. A bot replying in a group breaks that by
 * construction — the reply is visible to everybody present, and a channel may
 * hold people from two different clients. Answering "you have 3 items waiting"
 * tells the room that this person has three items; answering with a clause
 * tells them the clause.
 *
 * So the bot answers with a BUTTON and nothing else. Each person taps it, the
 * Mini App opens for them alone, and their own RLS decides what they see.
 * Nothing scoped is ever spoken aloud.
 *
 * -----------------------------------------------------------------------------
 * THAT RULE IS THE SHAPE OF THIS MODULE, NOT A COMMENT ASKING NICELY
 * -----------------------------------------------------------------------------
 *
 * `buildReply` returns MESSAGE KEYS and a URL. It takes no `Ctx`, no Supabase
 * client, and no free text, so there is no field through which a run title, a
 * project name or a count could travel — the same reasoning as Execute's open
 * items, which are shown to a model as ids because a contract that offers no
 * way to break a rule beats a rule somebody has to remember.
 *
 * A later, well-meant `You have {n} items waiting` cannot be added here
 * without first giving this module a way to count, and `telegram-checks`
 * fails if it ever imports one.
 */

import { timingSafeEqual } from "node:crypto";

/**
 * Is this request really from Telegram?
 *
 * NOT an HMAC, and the difference matters when reading this beside
 * `verify.ts` or the LINE channel. Telegram does not sign the body: it echoes
 * back a secret YOU chose when calling `setWebhook`, in
 * `X-Telegram-Bot-Api-Secret-Token`. So this is a constant-time comparison of
 * two strings, and its strength is entirely the strength of the secret.
 *
 * Constant-time anyway. A timing oracle on a shared secret is worth no less
 * than one on a digest, and `===` on a secret is the habit this avoids.
 */
export function verifyWebhookSecret(header: string | null | undefined, secret: string): boolean {
  if (!header || !secret) return false;
  const a = Buffer.from(header, "utf8");
  const b = Buffer.from(secret, "utf8");
  /* Length is not secret — Telegram sends back exactly what was registered —
     and timingSafeEqual throws on a mismatch, so it is checked first. */
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type TelegramCommand = {
  /** Lower-case, without the leading slash or the `@botname` suffix. */
  name: string;
  /** Everything after the command, trimmed. May be empty. */
  payload: string;
  chatId: number;
  /** `private`, `group`, `supergroup`, `channel` — Telegram's own word. */
  chatType: string;
  /** Telegram's id for whoever typed it, as a string. Absent on channel posts. */
  fromId?: string;
  /** Their Telegram interface language, e.g. `th`. Absent is common. */
  languageCode?: string;
};

/**
 * Pull a command out of an update, or null.
 *
 * In a group a command is addressed as `/karantai@some_bot`, and a bot must
 * ignore one aimed at a DIFFERENT bot sharing the channel — otherwise two bots
 * answer every message and each blames the other. `botUsername` is compared
 * case-insensitively because Telegram does not preserve case in the mention.
 *
 * Null for everything else: an edit, a join, a sticker, a message with no
 * text. Returning null rather than throwing is what lets the route answer 200
 * to Telegram — a non-2xx makes Telegram retry the same update, and a bot that
 * 500s on a sticker gets sent that sticker for hours.
 */
export function parseCommand(update: unknown, botUsername?: string): TelegramCommand | null {
  if (!update || typeof update !== "object") return null;
  const message = (update as { message?: unknown }).message;
  if (!message || typeof message !== "object") return null;

  const m = message as {
    text?: unknown;
    chat?: { id?: unknown; type?: unknown };
    from?: { id?: unknown; language_code?: unknown };
  };
  const text = typeof m.text === "string" ? m.text.trim() : "";
  if (!text.startsWith("/")) return null;

  const chatId = m.chat?.id;
  if (typeof chatId !== "number") return null;

  const [head, ...rest] = text.split(/\s+/);
  const [rawName, addressed] = head.slice(1).split("@");
  if (addressed && botUsername && addressed.toLowerCase() !== botUsername.toLowerCase()) {
    /* Aimed at another bot in the same channel. Not ours to answer. */
    return null;
  }

  return {
    name: rawName.toLowerCase(),
    payload: rest.join(" ").trim(),
    chatId,
    chatType: typeof m.chat?.type === "string" ? m.chat.type : "private",
    fromId: typeof m.from?.id === "number" || typeof m.from?.id === "string"
      ? String(m.from.id)
      : undefined,
    languageCode: typeof m.from?.language_code === "string" ? m.from.language_code : undefined,
  };
}

/**
 * Telegram's own rule for a `startapp` value: `A-Za-z0-9_-`, up to 64.
 *
 * VALIDATED, never repaired. A project slug is something a person TYPED, and
 * CLAUDE.md draws the line there: sanitise what the product derives, validate
 * what a person typed. Quietly stripping `DMCR!!` to `DMCR` would open a
 * project they did not name — and on the day two slugs differ only by a
 * character this strips, it would open the wrong one silently.
 */
export function isValidStartParam(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

/**
 * What the bot says back — as KEYS, never as text.
 *
 * `ok: false` is still a reply: somebody typed something in a channel and a
 * bot that answers nothing looks broken. It carries a key too, so the refusal
 * is translated and says which character was wrong.
 */
export type TelegramReply =
  | { ok: true; chatId: number; textKey: string; buttonKey: string; url: string }
  | { ok: false; chatId: number; textKey: string; vars?: Record<string, string> };

/** The commands this bot answers. `/start` is what Telegram sends when
 *  somebody opens a private chat with it for the first time. */
const COMMANDS = new Set(["karantai", "karant", "start"]);

export function buildReply(cmd: TelegramCommand, appUrl: string): TelegramReply | null {
  if (!COMMANDS.has(cmd.name)) return null;

  if (!appUrl) {
    /* Unconfigured deployment — a fact about the server, told as one. */
    return { ok: false, chatId: cmd.chatId, textKey: "telegram.bot.notConfigured" };
  }

  if (cmd.payload) {
    if (!isValidStartParam(cmd.payload)) {
      return {
        ok: false,
        chatId: cmd.chatId,
        textKey: "telegram.bot.badPayload",
        /* The value is echoed because the person typed it and needs to see
           WHICH of their characters was refused. It came from the room; it is
           not something the database told us. */
        vars: { value: cmd.payload.slice(0, 64) },
      };
    }
    return {
      ok: true,
      chatId: cmd.chatId,
      textKey: "telegram.bot.openProject",
      buttonKey: "telegram.bot.button",
      url: `${appUrl}?startapp=${cmd.payload}`,
    };
  }

  return {
    ok: true,
    chatId: cmd.chatId,
    textKey: "telegram.bot.open",
    buttonKey: "telegram.bot.button",
    url: appUrl,
  };
}
