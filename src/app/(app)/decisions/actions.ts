"use server";

/**
 * Thin cookie binding for the decision inbox — what the inbox derives from,
 * and why "yours" is presentation rather than authority, is written in
 * `src/lib/decisions/inbox.ts`; `app/api/v1/org/decisions/route.ts` binds the
 * same function to a bearer token (docs/adr/0006-one-door.md).
 */

import { buildCtx } from "@/lib/api/ctx";
import * as mod from "@/lib/decisions/inbox";

// one-door: src/lib/decisions/inbox.ts

export type { DecisionInbox, DecisionItem } from "@/lib/decisions/inbox";

export async function loadDecisionInbox(): Promise<mod.DecisionInbox> {
  return mod.loadDecisionInbox(await buildCtx({ kind: "cookie" }));
}
