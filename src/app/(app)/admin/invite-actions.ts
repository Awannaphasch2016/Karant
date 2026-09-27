"use server";

/**
 * Cookie bindings for invitations — 0086. Thin by the rule: build the ctx, call
 * the module, return. `src/app/api/v1/org/invites/` binds the same module to a
 * bearer token (docs/adr/0006-one-door.md).
 *
 * A SEPARATE FILE from `actions.ts` rather than more exports in it, because
 * every export of a `"use server"` module must be an async function and this one
 * also wants to hand the browser two CONSTANTS — the default and maximum expiry.
 * Those live in the module itself (`src/lib/org/invites.ts`), which the client
 * component imports directly; putting them here would be the mistake CLAUDE.md
 * names about `TTL_DAYS` and `mcp/actions.ts`.
 */

import { buildCtx } from "@/lib/api/ctx";
import * as invites from "@/lib/org/invites";

// one-door: src/lib/org/invites.ts

export async function createInvite(
  email: string,
  role: string,
  days: number,
  note: string,
): Promise<invites.CreateResult> {
  const ctx = await buildCtx({ kind: "cookie" });
  const orgId = (await ctx.getOrgId()) ?? "";
  return invites.createInvite(ctx, orgId, email, role, days, note);
}

export async function revokeInvite(inviteId: string): Promise<invites.Result> {
  return invites.revokeInvite(await buildCtx({ kind: "cookie" }), inviteId);
}

export async function acceptInvite(token: string): Promise<invites.AcceptResult> {
  return invites.acceptInvite(await buildCtx({ kind: "cookie" }), token);
}
