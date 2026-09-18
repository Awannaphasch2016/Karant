import * as factory from "./factory";
import * as email from "./email";
import * as line from "./line";
import { V2_OPENAPI } from "@/lib/factory/v2-openapi";
import * as admin from "./admin";
import * as mcp from "./mcp";
import * as org from "./org";
import * as projects from "./projects";
import * as runs from "./runs";
import * as ask from "@/lib/api/openapi/ask";

/**
 * GET /api/v1/openapi.json — one document for every bearer route.
 *
 * Each feature contributes ONE file in this folder exporting `paths`, an
 * OpenAPI 3 fragment keyed by its `/api/v1/<feature>/...` paths, and is listed
 * in FRAGMENTS below. Nobody edits another feature's file; a lift agent adds
 * its own and one line here. The Factory V2 document predates the `/api/v1`
 * prefix and is REFERENCED rather than copied — its paths are merged in under
 * the `/api/factory-v2/...` keys it already declares, so a client reading this
 * one document sees every route Karant answers over a bearer token.
 *
 * Two fragments declaring the same path is an authoring error, not a merge
 * rule; it throws at build time rather than letting the later one win quietly.
 */

export type OpenApiPaths = Record<string, unknown>;

export type OpenApiFragment = { paths: OpenApiPaths };

/** Per-feature fragments. Add yours here; keep the list alphabetical. */
const FRAGMENTS: OpenApiFragment[] = [admin, ask, email, factory, line, mcp, org, projects, runs];

function mergePaths(sources: OpenApiFragment[]): OpenApiPaths {
  const out: OpenApiPaths = {};
  for (const { paths } of sources) {
    for (const [path, item] of Object.entries(paths)) {
      if (path in out) throw new Error(`openapi: path declared twice: ${path}`);
      out[path] = item;
    }
  }
  return out;
}

export const V1_OPENAPI = {
  openapi: V2_OPENAPI.openapi,
  info: {
    ...V2_OPENAPI.info,
    title: "Karant API",
  },
  components: V2_OPENAPI.components,
  security: V2_OPENAPI.security,
  paths: mergePaths([V2_OPENAPI as unknown as OpenApiFragment, ...FRAGMENTS]),
};
