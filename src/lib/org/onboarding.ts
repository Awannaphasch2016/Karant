import "server-only";
import type { Ctx } from "@/lib/api/ctx";

/**
 * Onboarding — bootstrap an organisation, ask to join one, take the ask back.
 * The ONE DOOR module (docs/adr/0006-one-door.md), lifted from
 * `app/(auth)/onboarding/actions.ts` on 2026-08-21; the thin actions there and
 * the `/api/v1/org/...` routes both call these.
 *
 * The join-request design — a wrong slug answers the same as a right one
 * (0042), an unresolved request answers the same as none (0045) — lives in
 * the RPCs, and this module passes their answer through unchanged. A route
 * that calls it leaks exactly what the action leaks: nothing about who exists.
 */

export type BootstrapResult = { ok: true; orgId: string } | { ok: false; message: string };

/** Postgres unique-violation. Retried, not surfaced — a taken slug is not the user's problem. */
const UNIQUE_VIOLATION = "23505";
const SLUG_ATTEMPTS = 5;

/** Longest ASCII slug kept from a name. Slugs are display ids, not keys. */
const SLUG_MAX_LEN = 40;

/**
 * Turn an organisation name into a URL-safe slug.
 *
 * Thai has no case and no word spaces, so a name that is entirely Thai
 * transliterates to nothing under an ASCII-only filter — and an empty slug hits
 * the NOT NULL constraint with an error the user cannot act on. When nothing
 * survives, fall back to a stable prefix plus a random suffix rather than
 * failing.
 */
function slugify(name: string): string {
  const ascii = name
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LEN);
  return ascii.length >= 2 ? ascii : "org";
}

function withSuffix(base: string, attempt: number): string {
  if (attempt === 0) return base;
  // Short, lowercase, collision-tolerant. Not security-sensitive — this is a
  // display slug, not a token.
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base}-${suffix}`;
}

export async function bootstrapOrg(ctx: Ctx, name: string): Promise<BootstrapResult> {
  const { supabase, t } = ctx;
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return { ok: false, message: t("onboardingError.nameTooShort") };
  }
  if (trimmed.length > 120) {
    return { ok: false, message: t("onboardingError.nameTooLong") };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: t("onboardingError.notSignedIn") };

  const base = slugify(trimmed);

  for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
    const { data, error } = await supabase.rpc("bootstrap_org", {
      org_name: trimmed,
      org_slug: withSuffix(base, attempt),
    });

    if (!error) {
      // bootstrap_org is idempotent: if the caller already belongs to an org it
      // returns that org rather than creating a second one. Both paths land here.
      return { ok: true, orgId: String(data) };
    }

    if (error.code === UNIQUE_VIOLATION) continue;

    if (/not authenticated/i.test(error.message)) {
      return { ok: false, message: t("onboardingError.sessionExpired") };
    }
    if (/agent principal/i.test(error.message)) {
      return { ok: false, message: t("onboardingError.agentPrincipal") };
    }
    return { ok: false, message: t("onboardingError.createFailed", { error: error.message }) };
  }

  return {
    ok: false,
    message: t("onboardingError.slugCollision", { attempts: SLUG_ATTEMPTS }),
  };
}

export type JoinResult = { ok: true } | { ok: false; message: string };

/**
 * Ask to join an organisation you were told the slug of.
 *
 * ---------------------------------------------------------------------------
 * THE ANSWER IS THE SAME WHETHER OR NOT THAT ORGANISATION EXISTS
 * ---------------------------------------------------------------------------
 *
 * `org_request_join()` returns `sent` for a slug that resolves and for one that
 * does not, and this passes that through unchanged. One Karant deployment serves
 * many software houses, so a form that said "no such organisation" would answer
 * "who else buys this product" to anyone willing to type. The approval queue
 * absorbs a lucky guess: a pending row an admin does not recognise, which they
 * deny.
 *
 * Same discipline as `requestPasswordReset` — one answer on the success path,
 * not conditional on anything the database knows about who exists.
 */
/**
 * ORGANISATIONS THAT CHOSE TO BE FINDABLE — 0083.
 *
 * Public only, and name + slug only. A private organisation is absent from
 * this list in the same way a nonexistent one is: the directory is the
 * consequence of a choice its owner made, never a window onto the tenancy.
 *
 * Returns an EMPTY list on error rather than throwing. Nothing on the
 * onboarding page depends on it — the slug box works without it — and a
 * signup screen that 500s because a list could not be read would block the one
 * path a new person has.
 */
export async function orgDirectory(
  ctx: Ctx,
): Promise<Array<{ id: string; slug: string; name: string }>> {
  const { data, error } = await ctx.supabase.rpc("org_public_directory");
  if (error) return [];
  return (data ?? []) as Array<{ id: string; slug: string; name: string }>;
}

export async function requestJoin(
  ctx: Ctx,
  slug: string,
  note: string,
  role?: string,
): Promise<JoinResult> {
  const { supabase, t } = ctx;
  const wanted = slug.trim();
  if (!wanted) return { ok: false, message: t("onboarding.join.slugRequired") };

  const { data, error } = await supabase.rpc("org_request_join", {
    p_slug: wanted,
    p_note: note.trim() || undefined,
    /*
      THE POSITION ASKED FOR, never granted. 0083 stores it as advisory and
      `org_decide_join` does not read it — the approver picks the role. Owner
      is excluded at the form, because a stranger asking to own the company is
      not a request anybody wants to see in a queue.
    */
    p_role: role?.trim() || undefined,
  });
  if (error) return { ok: false, message: t("onboarding.join.failed", { error: error.message }) };

  const status = (data as { status: string }[] | null)?.[0]?.status ?? "sent";
  switch (status) {
    case "sent":
      return { ok: true };
    case "already_member":
      return { ok: false, message: t("onboarding.join.alreadyMember") };
    case "not_signed_in":
      return { ok: false, message: t("onboarding.join.notSignedIn") };
    default:
      return { ok: false, message: t("onboarding.join.refused") };
  }
}

/** Take it back. The only write the RLS policy allows on this table. */
export type PendingRequest = {
  id: string;
  requestedSlug: string;
  requestedRole: string | null;
  createdAt: string;
};

/**
 * EVERY request this person has in flight — 0087.
 *
 * `org_my_join_request()` (0045) is `limit 1`, which was right while one was the
 * maximum. 0087 widened the index to one pending request per ORGANISATION, so a
 * screen built on the singular would show one of several and silently drop the
 * rest — and the person would have no way to withdraw the ones they could not
 * see, which is the dead end 0045 added withdrawal to avoid.
 *
 * IT DOES NOT RETURN org_id, and neither does the function behind it. That column
 * is the one-step oracle 0045 withheld and 0083 closed at the grant level: a real
 * slug resolving to a uuid while a nonsense one resolves to null answers "does
 * this organisation exist" in one step. The slug shown back is the one the PERSON
 * TYPED, which tells them nothing they did not supply.
 */
export async function myPendingRequests(ctx: Ctx): Promise<PendingRequest[]> {
  const { data, error } = await ctx.supabase.rpc("org_my_join_requests");
  if (error) return [];
  return ((data ?? []) as Array<{
    id: string; requested_slug: string; requested_role: string | null; created_at: string;
  }>).map((r) => ({
    id: r.id,
    requestedSlug: r.requested_slug,
    requestedRole: r.requested_role ?? null,
    createdAt: r.created_at,
  }));
}

export async function withdrawJoinRequest(ctx: Ctx, requestId: string): Promise<JoinResult> {
  const { supabase, t } = ctx;
  const { error } = await supabase
    .from("org_join_requests")
    .update({ state: "withdrawn" })
    .eq("id", requestId);
  if (error) return { ok: false, message: t("onboarding.join.failed", { error: error.message }) };
  return { ok: true };
}
