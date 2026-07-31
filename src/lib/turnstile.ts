import "server-only";

/**
 * Cloudflare Turnstile — canonical server-side verification.
 *
 * Browser → our backend → siteverify. NEVER browser → siteverify: the secret
 * would have to reach the client, and a verdict the client computes is a
 * verdict the client can forge.
 *
 * `server-only` makes that structural rather than a convention — importing this
 * from a client component fails the build.
 *
 * The token is single-use. Cloudflare's edge redeems it at siteverify and
 * rejects any second attempt with `timeout-or-duplicate`, which is why every
 * form that can show an inline error must call `turnstile.reset()` before the
 * user retries. See `TurnstileWidget`.
 */

// One definition, in a client-safe module, because the FORM needs it too and
// this file is server-only.
export { TURNSTILE_FIELD_NAME as TURNSTILE_FIELD } from "@/app/(auth)/form-constants";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: string; codes: string[] };

/**
 * Cloudflare's documented error codes, translated where the user can act.
 *
 * Most cannot be acted on and are a configuration problem — those pass through
 * with the raw code so whoever reads the report can search for it.
 */
function readableFailure(codes: string[]): string {
  if (codes.includes("timeout-or-duplicate")) {
    return "That verification has already been used. Reload the page and try again.";
  }
  if (codes.includes("invalid-input-response") || codes.includes("missing-input-response")) {
    return "Verification failed. Complete the challenge and try again.";
  }
  if (codes.includes("invalid-input-secret") || codes.includes("missing-input-secret")) {
    // Ours, not theirs. Say so plainly rather than blaming the user.
    return "Bot verification is misconfigured on the server (TURNSTILE_SECRET_KEY). This is not your fault.";
  }
  return `Verification failed (${codes.join(", ") || "no code"}). Try again.`;
}

/**
 * Verify a Turnstile token. Fails CLOSED — a network error, a non-2xx, or a
 * non-JSON body all deny.
 *
 * @param token   the `cf-turnstile-response` value from the request
 * @param remoteIp client IP, when the framework can supply one
 */
export async function verifyTurnstile(
  token: string | null | undefined,
  remoteIp?: string | null,
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();

  if (!secret) {
    /*
      Deliberately fails closed rather than waving the request through.

      A misconfigured captcha that silently allows everything is worse than no
      captcha, because the dashboard shows a widget and everyone assumes the
      form is protected. `npm run env-check` reports the missing variable, and
      this says the same thing at the point of use.
    */
    return {
      ok: false,
      reason: "Bot verification is not configured on the server (TURNSTILE_SECRET_KEY is unset).",
      codes: ["missing-input-secret"],
    };
  }

  if (!token) {
    return {
      ok: false,
      reason: "Complete the bot-verification challenge before submitting.",
      codes: ["missing-input-response"],
    };
  }

  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  let parsed: { success?: boolean; "error-codes"?: string[] };
  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`siteverify ${res.status}`);
    parsed = await res.json();
  } catch (err) {
    return {
      ok: false,
      reason: "Could not reach the bot-verification service. Try again in a moment.",
      codes: [`network:${err instanceof Error ? err.message : String(err)}`],
    };
  }

  // `success === true` is the only thing that lets a request through.
  if (parsed.success === true) return { ok: true };

  const codes = parsed["error-codes"] ?? [];
  return { ok: false, reason: readableFailure(codes), codes };
}

/**
 * Best-effort client IP from the request headers.
 *
 * `remoteip` is optional in siteverify and Cloudflare treats a wrong value as
 * worse than an absent one, so anything unparseable returns null rather than a
 * guess. On Vercel `x-forwarded-for` is a comma-separated chain; the client is
 * the first entry.
 */
export function clientIpFrom(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("cf-connecting-ip") ?? headers.get("x-real-ip") ?? null;
}
