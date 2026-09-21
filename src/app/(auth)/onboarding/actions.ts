"use server";

/**
 * Thin cookie bindings — the slug rules, the idempotent bootstrap and the
 * "a wrong slug answers the same" discipline live in `src/lib/org/onboarding.ts`;
 * the `/api/v1/org/...` routes bind the same functions to a bearer token
 * (docs/adr/0006-one-door.md).
 */

import { buildCtx } from "@/lib/api/ctx";
import * as mod from "@/lib/org/onboarding";

// one-door: src/lib/org/onboarding.ts

export type { BootstrapResult, JoinResult } from "@/lib/org/onboarding";

export async function bootstrapOrg(name: string): Promise<mod.BootstrapResult> {
  return mod.bootstrapOrg(await buildCtx({ kind: "cookie" }), name);
}

export async function requestJoin(
  slug: string,
  note: string,
  role?: string,
): Promise<mod.JoinResult> {
  return mod.requestJoin(await buildCtx({ kind: "cookie" }), slug, note, role);
}

export async function withdrawJoinRequest(requestId: string): Promise<mod.JoinResult> {
  return mod.withdrawJoinRequest(await buildCtx({ kind: "cookie" }), requestId);
}
