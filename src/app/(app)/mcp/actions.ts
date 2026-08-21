"use server";

/**
 * Cookie-context bindings for MCP connections.
 *
 * The operations live in `src/lib/mcp/connections.ts` now — this file only
 * binds them (docs/adr/0006-one-door.md); `app/api/v1/mcp/connections` binds
 * the same module to a bearer token. Nothing may be added here beyond calling
 * `actionCtx()`. The commentary — why the password is asked for again, why the
 * sign-in uses a throwaway client, why revoke ends the Supabase session, why
 * the expiry sweep is not a scheduler — moved with the code. The token is
 * still shown ONCE: it is in the creation result and nowhere else.
 */

import { actionCtx } from "@/lib/api/ctx";
import * as mcp from "@/lib/mcp/connections";
import type { TtlDays } from "@/lib/mcp/ttl";

// one-door: src/lib/mcp/connections.ts

export type { IssueResult, RevokeResult } from "@/lib/mcp/connections";

export async function createConnection(
  label: string,
  password: string,
  captchaToken?: string,
  ttlDays?: TtlDays,
): Promise<mcp.IssueResult> {
  return mcp.createConnection(await actionCtx(), label, password, captchaToken, ttlDays);
}

export async function revokeConnection(connectionId: string): Promise<mcp.RevokeResult> {
  return mcp.revokeConnection(await actionCtx(), connectionId);
}

export async function sweepExpiredConnections(): Promise<{ swept: number }> {
  return mcp.sweepExpiredConnections(await actionCtx());
}
