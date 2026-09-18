/**
 * Sending one email through Resend — #175. The ONLY reader of `RESEND_API_KEY`.
 *
 * TWO CALLERS, both pinned by `member-added-checks`: the "added to an
 * organisation" email (`./member-added.ts`), sent when an admin adds someone on
 * the /admin/members form; and "Send test" in the /admin template editor
 * (`./test-email.ts`, 0085, 10 per person per 24 hours). The invitation flow
 * (#125) is designed and not built, so nothing sends an invitation yet.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT REFUSES, AND HOW
 * -----------------------------------------------------------------------------
 *
 * - No key or no From address: REFUSED, reported with the variable names, and
 *   no network call is made. Never a throw — a caller that forgot to catch
 *   would turn an unconfigured deployment into a crash page.
 * - A From address on a free-mail domain: REFUSED before the network. Resend
 *   sends only from a domain the account has verified by DNS, and nobody can
 *   verify gmail.com; the request would be a guaranteed 403 that reads like an
 *   account problem.
 * - A non-2xx from Resend: returned with Resend's own message. The key never
 *   appears in any message this file produces.
 *
 * `fetch` only, no SDK: one POST does not justify a dependency, and the suite
 * can stub it (`scripts/resend-checks.mts`).
 */

const API = "https://api.resend.com";

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export type SendInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  /** Where a reply goes — the person who caused the email, not Karant. */
  replyTo?: string;
  /**
   * Makes a retried send deliver once. Resend keeps it 24 hours and caps it at
   * 256 characters. Build it from the thing being sent (`invite-<id>`), never
   * from a timestamp, or a retry gets a new key and sends twice.
   */
  idempotencyKey?: string;
};

export type SendResult =
  | { ok: true; id: string }
  | { ok: false; status: number; error: string };

/*
  Domains that cannot be verified in Resend because nobody can publish their DNS.
  WHOLE DOMAINS, anchored at the `@`: a prefix match on `me.` would refuse a
  real sending subdomain such as `me.karant.co`.
*/
const FREE_MAIL = /@(?:gmail\.com|googlemail\.com|yahoo\.com|yahoo\.co\.[a-z]{2}|ymail\.com|hotmail\.com|hotmail\.co\.[a-z]{2}|outlook\.com|live\.com|msn\.com|icloud\.com|me\.com|aol\.com|proton\.me|protonmail\.com)>?$/i;

export function isFreeMailFrom(from: string): boolean {
  return FREE_MAIL.test(from.trim());
}

type SettingName = "RESEND_API_KEY" | "RESEND_FROM_EMAIL";

function setting(name: SettingName): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

/**
 * The NAMES of the settings that are unset — never their values. A caller asks
 * this before doing the work of building an email, so an unconfigured
 * deployment reads no rows and says why it did not send.
 */
export function missingResendSettings(): SettingName[] {
  return (["RESEND_API_KEY", "RESEND_FROM_EMAIL"] as const).filter((n) => !setting(n));
}

/*
  HOW LONG A SEND MAY TAKE. The one caller runs inside the /admin/members
  form's server action, AFTER the person has been added. A Resend that stalls
  with no limit would hold that action until the platform kills it, and the
  admin would see an error page for an add that succeeded. 8 s is inside
  Vercel's smallest function limit (10 s), so the abort — reported as "Resend
  did not answer" — always arrives first.
*/
export const SEND_TIMEOUT_MS = 8_000;

/**
 * Why a send would be refused before the network, or null when it would not:
 * a setting missing, or a free-mail From nobody can verify. A caller that
 * spends something BEFORE sending (the test email's daily allowance) asks this
 * first. Names settings, never values.
 */
export function resendNotReady(): string | null {
  const missing = missingResendSettings();
  if (missing.length) return `${missing.join(" and ")} not set`;
  if (isFreeMailFrom(setting("RESEND_FROM_EMAIL") ?? "")) return "RESEND_FROM_EMAIL is on a free-mail domain, which Resend cannot send from";
  return null;
}

export async function sendEmail(
  input: SendInput,
  fetchImpl: FetchLike = fetch,
  timeoutMs: number = SEND_TIMEOUT_MS,
): Promise<SendResult> {
  const key = setting("RESEND_API_KEY");
  const from = setting("RESEND_FROM_EMAIL");
  if (!key || !from) {
    const missing = missingResendSettings().join(" and ");
    return { ok: false, status: 0, error: `${missing} not set — refusing to send; nothing left this server.` };
  }
  if (isFreeMailFrom(from)) {
    return {
      ok: false,
      status: 0,
      error:
        "RESEND_FROM_EMAIL is on a free-mail domain. Resend sends only from a domain verified by DNS, " +
        "which nobody can do for a free-mail provider — use an address on a domain you own. Nothing was sent.",
    };
  }
  if (input.idempotencyKey && input.idempotencyKey.length > 256) {
    return { ok: false, status: 0, error: "idempotencyKey is longer than Resend's 256-character limit. Nothing was sent." };
  }

  const body = {
    from,
    to: Array.isArray(input.to) ? input.to : [input.to],
    subject: input.subject,
    html: input.html,
    ...(input.text ? { text: input.text } : {}),
    ...(input.replyTo ? { reply_to: input.replyTo } : {}),
  };

  try {
    const res = await fetchImpl(`${API}/emails`, {
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    const text = await res.text().catch(() => "");
    if (!res.ok) {
      /* Resend's error body is `{ statusCode, message, name }` — its own prose, never the key. */
      let message = text.slice(0, 500);
      try {
        const j = JSON.parse(text) as { message?: unknown; name?: unknown };
        if (typeof j.message === "string") message = typeof j.name === "string" ? `${j.name}: ${j.message}` : j.message;
      } catch {
        /* a non-JSON error body is still an error; the raw text says what it can */
      }
      return { ok: false, status: res.status, error: `Resend answered ${res.status}${message ? `: ${message}` : ""}` };
    }
    let id: unknown = null;
    try {
      id = (JSON.parse(text) as { id?: unknown }).id;
    } catch {
      /* handled below */
    }
    if (typeof id !== "string" || !id) {
      return { ok: false, status: res.status, error: "Resend answered success without a message id; treating it as not sent." };
    }
    return { ok: true, id };
  } catch (e) {
    return { ok: false, status: 0, error: `Resend did not answer: ${e instanceof Error ? e.message : String(e)}` };
  }
}
