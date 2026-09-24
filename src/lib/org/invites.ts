import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Ctx } from "@/lib/api/ctx";
import {
  INVITE_MAX_DAYS,
  INVITE_DEFAULT_DAYS,
  INVITE_TOKEN_PREFIX as TOKEN_PREFIX,
  inviteState,
  parseInviteToken,
  type InviteRow,
} from "@/lib/org/invite-shape";

export { INVITE_DEFAULT_DAYS, INVITE_MAX_DAYS, parseInviteToken };
export type { InviteRow };

/**
 * INVITING SOMEBODY WHO ALREADY WORKS SOMEWHERE ELSE — 0086.
 *
 * The one-door module (docs/adr/0006-one-door.md) for the other half of 0084's
 * asymmetric doors. `org_add_member_by_email` refuses a cross-org address and
 * still does; this is the route that lets a person JOIN rather than be applied.
 *
 * -----------------------------------------------------------------------------
 * THE TOKEN IS MINTED HERE AND HASHED BEFORE IT CROSSES THE WIRE
 * -----------------------------------------------------------------------------
 *
 * Only `sha256(token)` is ever sent to Postgres, so the database holds no
 * material that can construct a working link. 0086's header gives the reason
 * this is done in the application rather than with pgcrypto: a token passed as a
 * statement parameter can surface in `pg_stat_statements`, in a slow-query log,
 * and in whatever the pooler records. A hash computed before the wire cannot.
 *
 * THE PLAINTEXT IS RETURNED EXACTLY ONCE, from `createInvite`, and nothing
 * persists it. That mirrors `/mcp`, where the same rule is enforced by the same
 * absence of a second read path.
 */

export type Result = { ok: true; message?: string } | { ok: false; message: string };
export type CreateResult =
  | { ok: true; token: string; inviteId: string; expiresAt: string }
  | { ok: false; message: string };

/**
 * 32 bytes, base64url, behind a version prefix.
 *
 * `krnt_inv_` rather than `krnt_v1.` — the MCP prefix — because the two are
 * different kinds of credential and a person pasting one into the other's box
 * should be told so by the string itself. 256 bits so that `token_hash`'s
 * uniqueness is a mathematical fact rather than a collision the insert has to
 * handle.
 */
const TOKEN_BYTES = 32;

export function mintInviteToken(): string {
  return TOKEN_PREFIX + randomBytes(TOKEN_BYTES).toString("base64url");
}

/**
 * sha256 as 64 lowercase hex characters — the shape 0086's CHECK constraint
 * requires. Exported so a check can prove the same input yields the hash the
 * database accepted, without going through the whole flow.
 */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Every invite for an organisation, newest first.
 *
 * THE STATE IS DERIVED HERE TOO, by the same rules the database uses, because
 * two timestamps and a clock are the only inputs and a stored column would be a
 * third source for a two-source fact.
 */
export async function listInvites(ctx: Ctx, orgId: string): Promise<InviteRow[]> {
  const { data, error } = await ctx.supabase
    .from("org_invites")
    .select("id, email, role, note, created_at, expires_at, accepted_at, revoked_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });
  if (error) return [];

  const now = Date.now();
  return (data ?? []).map((r) => ({
    id: r.id as string,
    email: r.email as string,
    role: r.role as string,
    note: (r.note as string | null) ?? null,
    created_at: r.created_at as string,
    expires_at: r.expires_at as string,
    accepted_at: (r.accepted_at as string | null) ?? null,
    revoked_at: (r.revoked_at as string | null) ?? null,
    state: inviteState(
      r.accepted_at as string | null,
      r.revoked_at as string | null,
      r.expires_at as string,
      now,
    ),
  }));
}

export async function createInvite(
  ctx: Ctx,
  orgId: string,
  email: string,
  role: string,
  days = INVITE_DEFAULT_DAYS,
  note = "",
): Promise<CreateResult> {
  const { supabase, t } = ctx;

  const address = email.trim().toLowerCase();
  if (!address || !address.includes("@")) {
    return { ok: false, message: t("invites.error.badEmail") };
  }
  if (!role.trim()) return { ok: false, message: t("invites.error.roleRequired") };
  if (!Number.isInteger(days) || days < 1 || days > INVITE_MAX_DAYS) {
    return { ok: false, message: t("invites.error.badExpiry", { max: INVITE_MAX_DAYS }) };
  }

  const token = mintInviteToken();

  const { data, error } = await supabase.rpc("org_invite_create", {
    p_org: orgId,
    p_email: address,
    p_role: role.trim(),
    p_token_hash: hashInviteToken(token),
    p_days: days,
    p_note: note.trim() || undefined,
  });
  if (error) return { ok: false, message: t("invites.error.failed", { error: error.message }) };

  const row = (data as { status: string; invite_id: string | null }[] | null)?.[0];
  const status = row?.status ?? "failed";

  if (status === "ok" && row?.invite_id) {
    /*
      The expiry is computed here for display only. The database's `now()` is
      authoritative and may differ by the round trip; a screen saying "expires
      8 Oct" does not need to agree to the second, and nothing decides anything
      on this value.
    */
    const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
    return { ok: true, token, inviteId: row.invite_id, expiresAt };
  }

  return { ok: false, message: inviteCreateMessage(ctx, status) };
}

/**
 * One status word to one sentence. Separate from `createInvite` so a check can
 * assert that every word the function can return has a message — the failure
 * mode being a new status that renders as a raw identifier on screen.
 */
export function inviteCreateMessage(ctx: Ctx, status: string): string {
  const { t } = ctx;
  switch (status) {
    case "not_signed_in":       return t("invites.error.notSignedIn");
    case "refused":             return t("invites.error.refused");
    case "not_allowed":         return t("invites.error.notAllowed");
    case "bad_email":           return t("invites.error.badEmail");
    case "bad_token":           return t("invites.error.badToken");
    case "owner_not_invitable": return t("invites.error.ownerNotInvitable");
    case "no_such_role":        return t("invites.error.noSuchRole");
    case "above_your_rank":     return t("invites.error.aboveYourRank");
    case "already_member":      return t("invites.error.alreadyMember");
    case "already_invited":     return t("invites.error.alreadyInvited");
    case "bad_expiry":          return t("invites.error.badExpiry", { max: INVITE_MAX_DAYS });
    default:                    return t("invites.error.failed", { error: status });
  }
}

export type PeekResult =
  | {
      ok: true;
      orgName: string;
      orgSlug: string;
      role: string;
      roleLabel: string;
      expiresAt: string;
    }
  | { ok: false; reason: "not_found" | "revoked" | "already_accepted" | "expired"; message: string };

/**
 * What the accept screen may say before anybody signs in.
 *
 * `org_invite_peek` is granted to `anon` on purpose (0086 §7): the link arrives
 * in a mailbox and lands in whatever browser is nearest, and a page that can only
 * say "sign in and we will tell you what this is" is how an invitation gets
 * mistaken for phishing.
 */
export async function peekInvite(ctx: Ctx, rawToken: string): Promise<PeekResult> {
  const { supabase, t } = ctx;
  const token = parseInviteToken(rawToken);
  if (!token) {
    return { ok: false, reason: "not_found", message: t("invites.accept.notFound") };
  }

  const { data, error } = await supabase.rpc("org_invite_peek", {
    p_token_hash: hashInviteToken(token),
  });
  if (error) {
    return { ok: false, reason: "not_found", message: t("invites.accept.notFound") };
  }

  const row = (data as Array<{
    status: string; org_name: string | null; org_slug: string | null;
    role: string | null; role_label: string | null; expires_at: string | null;
  }> | null)?.[0];

  switch (row?.status) {
    case "ok":
      return {
        ok: true,
        orgName: row.org_name ?? "",
        orgSlug: row.org_slug ?? "",
        role: row.role ?? "",
        roleLabel: row.role_label ?? row.role ?? "",
        expiresAt: row.expires_at ?? "",
      };
    case "revoked":
      return { ok: false, reason: "revoked", message: t("invites.accept.revoked") };
    case "already_accepted":
      return { ok: false, reason: "already_accepted", message: t("invites.accept.alreadyAccepted") };
    case "expired":
      return { ok: false, reason: "expired", message: t("invites.accept.expired") };
    default:
      return { ok: false, reason: "not_found", message: t("invites.accept.notFound") };
  }
}

export type AcceptResult = { ok: true; orgSlug: string } | { ok: false; message: string };

export async function acceptInvite(ctx: Ctx, rawToken: string): Promise<AcceptResult> {
  const { supabase, t } = ctx;
  const token = parseInviteToken(rawToken);
  if (!token) return { ok: false, message: t("invites.accept.notFound") };

  const { data, error } = await supabase.rpc("org_invite_accept", {
    p_token_hash: hashInviteToken(token),
  });
  if (error) return { ok: false, message: t("invites.error.failed", { error: error.message }) };

  const row = (data as { status: string; org_slug: string | null }[] | null)?.[0];
  switch (row?.status) {
    case "ok":
      return { ok: true, orgSlug: row.org_slug ?? "" };
    case "already_member":
      /*
        A SUCCESS, not a failure. They are in the organisation the link named,
        which is what they pressed the button for — and the invite is spent, so
        pressing again would say `already_accepted` and read like an error.
      */
      return { ok: true, orgSlug: row.org_slug ?? "" };
    case "wrong_account":
      return { ok: false, message: t("invites.accept.wrongAccount") };
    case "revoked":
      return { ok: false, message: t("invites.accept.revoked") };
    case "already_accepted":
      return { ok: false, message: t("invites.accept.alreadyAccepted") };
    case "expired":
      return { ok: false, message: t("invites.accept.expired") };
    case "inviter_outranked":
      return { ok: false, message: t("invites.accept.inviterOutranked") };
    case "not_signed_in":
      return { ok: false, message: t("invites.error.notSignedIn") };
    default:
      return { ok: false, message: t("invites.accept.notFound") };
  }
}

export async function revokeInvite(ctx: Ctx, inviteId: string): Promise<Result> {
  const { supabase, t } = ctx;
  const { data, error } = await supabase.rpc("org_invite_revoke", { p_id: inviteId });
  if (error) return { ok: false, message: t("invites.error.failed", { error: error.message }) };

  const status = (data as { status: string }[] | null)?.[0]?.status ?? "failed";
  switch (status) {
    case "ok":                return { ok: true };
    case "not_found":         return { ok: false, message: t("invites.error.notFound") };
    case "not_allowed":       return { ok: false, message: t("invites.error.notAllowed") };
    case "already_accepted":  return { ok: false, message: t("invites.error.revokeAccepted") };
    case "not_signed_in":     return { ok: false, message: t("invites.error.notSignedIn") };
    default:                  return { ok: false, message: t("invites.error.failed", { error: status }) };
  }
}
