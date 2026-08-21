import "server-only";

/**
 * The bearer-token context for `app/api/factory-v2/`.
 *
 * The implementation moved to `src/lib/api/ctx.ts` on 2026-08-21 (ONE DOOR,
 * docs/adr/0006-one-door.md) so every feature's routes share it; the
 * reasoning — token verified before any query, no new authority, why the
 * middleware matcher excludes these routes — moved with it. This file stays so
 * the ten existing V2 routes keep importing what they always did.
 */
export { apiT, apiCtx, readJson, asResponse, type ApiAuth } from "@/lib/api/ctx";
