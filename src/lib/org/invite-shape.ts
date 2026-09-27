/**
 * The parts of an invitation that BOTH sides need — 0086.
 *
 * A plain module, deliberately: `src/lib/org/invites.ts` carries `import
 * "server-only"` because it reaches Postgres and hashes tokens, so a client
 * component importing a constant from it fails the build. CLAUDE.md names this
 * exact shape — `TTL_DAYS` lives in `src/lib/mcp/ttl.ts` and not in
 * `mcp/actions.ts` — and the reason is the same: every export of a `"use server"`
 * module must be an async function, and `tsc` has nothing to say about it.
 *
 * Nothing here touches a database, a secret or a clock it was not handed.
 */

export const INVITE_DEFAULT_DAYS = 14;
export const INVITE_MAX_DAYS = 90;

/** The prefix a person can recognise in a pasted string. */
export const INVITE_TOKEN_PREFIX = "krnt_inv_";

export type InviteState = "live" | "expired" | "accepted" | "revoked";

export type InviteRow = {
  id: string;
  email: string;
  role: string;
  note: string | null;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  /** Derived, never stored — see `inviteState`. */
  state: InviteState;
};

/**
 * What an invitation IS, from its two timestamps and a clock.
 *
 * DERIVED, NEVER STORED. A `state` column beside `accepted_at` and `revoked_at`
 * is a third source for a two-source fact, and they drift — the accepted row
 * whose state still says pending is the classic version of that bug. 0086's
 * `org_invite_peek` derives it the same way in SQL; this function exists so a
 * list page does not need a round trip per row to agree with it.
 *
 * ORDER MATTERS. Revoked beats accepted beats expired: an invite whose
 * organisation revoked it reads `revoked` because that is the operative fact.
 * 0086's CHECK forbids both timestamps at once, so that branch can only be
 * reached by a row written before the constraint existed — which is precisely
 * why the order is pinned rather than left to whichever `if` came first.
 *
 * Expiry is last because a spent invitation's expiry date is not interesting.
 */
export function inviteState(
  acceptedAt: string | null,
  revokedAt: string | null,
  expiresAt: string,
  now = Date.now(),
): InviteState {
  if (revokedAt) return "revoked";
  if (acceptedAt) return "accepted";
  if (new Date(expiresAt).getTime() <= now) return "expired";
  return "live";
}

/**
 * The i18n key for a state. A MAP rather than a template string, because
 * `t(\`invites.state.${s}\`)` is invisible to `npm run messages-checks` — it
 * cannot see a key that only exists at runtime, so a missing Thai translation
 * would ship as a blank chip instead of failing the suite.
 */
export const INVITE_STATE_LABEL_KEY: Record<InviteState, string> = {
  live: "invites.state.live",
  expired: "invites.state.expired",
  accepted: "invites.state.accepted",
  revoked: "invites.state.revoked",
};

/**
 * The token out of an invitation URL, or null.
 *
 * VALIDATED, NOT TRIMMED INTO SHAPE. A near-miss token is rejected here rather
 * than hashed and looked up: hashing an arbitrary string produces a perfectly
 * well-formed hash that simply matches nothing, so a malformed link would
 * otherwise report "this invitation does not exist" for what is really a copy
 * error — the most confusing sentence available, because it sends the person to
 * ask somebody to investigate a bug that is not there.
 *
 * In the PLAIN module rather than beside the hashing, because the accept page
 * calls it while signed out — where there is nothing to hash against and the only
 * useful question is whether the paste survived.
 */
export function parseInviteToken(raw: string | null | undefined): string | null {
  const token = (raw ?? "").trim();
  if (!token.startsWith(INVITE_TOKEN_PREFIX)) return null;
  const body = token.slice(INVITE_TOKEN_PREFIX.length);
  /* base64url of 32 bytes is 43 characters with no padding. */
  if (!/^[A-Za-z0-9_-]{43}$/.test(body)) return null;
  return token;
}
