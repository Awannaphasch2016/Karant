/**
 * The OpenAPI 3.0 description of `app/api/factory-v2/`.
 *
 * Hand-written and kept beside the routes it describes, not generated: the
 * surface is nine operations and a generator would be a dependency watching a
 * file that changes twice a year. If a route and this spec disagree, one of
 * them is wrong and the fix is a commit touching both — the same posture as
 * `config.ts` and the CHECKs it copies.
 *
 * Served at GET /api/factory-v2/openapi.json, unauthenticated: the spec leaks
 * nothing a reader of this repository does not already have.
 */

const RESULT = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    message: { type: "string", description: "Present when ok is false — a sentence a person can act on." },
  },
  required: ["ok"],
} as const;

export const V2_OPENAPI = {
  openapi: "3.0.3",
  info: {
    title: "Karant Factory V2 API",
    version: "0.1.0",
    description:
      "The Factory V2 run loop over HTTP — the same functions the /factory-v2 page calls, " +
      "bound to a bearer token instead of a session cookie. Authorization: Bearer <a signed-in " +
      "user's Supabase access_token>. Every operation runs under RLS as that user; the API " +
      "grants nothing the token could not already do against PostgREST directly. Station runs " +
      "call a model and are metered to usage_ledger — they cost real money. Everything produced " +
      "is a draft: not run, not tested, not reviewed.",
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT (Supabase access_token)" },
    },
    schemas: { Result: RESULT },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/api/factory-v2/projects": {
      get: {
        summary: "Projects this caller may start a run on",
        responses: { "200": { description: "ok · projects[] {id, name, status}" }, "401": { description: "No or invalid bearer token" } },
      },
    },
    "/api/factory-v2/runs": {
      post: {
        summary: "Start a run",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["workflowId", "projectId", "brief"],
                properties: {
                  workflowId: { type: "string", description: "A production line id from the ten in v2-model.ts, e.g. feature_development" },
                  projectId: { type: "string", format: "uuid" },
                  brief: { type: "string" },
                  modelId: { type: "string", nullable: true },
                  wantsClaudeMd: { type: "boolean" },
                  outputName: { type: "string", description: "Validated, never repaired — 0058's CHECK is the last word" },
                },
              },
            },
          },
        },
        responses: { "200": { description: "ok · runId" }, "400": { description: "Refused, with a sentence" }, "401": { description: "No or invalid bearer token" } },
      },
    },
    "/api/factory-v2/runs/{runId}": {
      get: {
        summary: "Run state: the row, the line definition (uses, decisions, modelStations), recent events, artifacts",
        parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        responses: { "200": { description: "ok · run · line · events · artifacts" }, "404": { description: "No such run visible to this caller" } },
      },
    },
    "/api/factory-v2/runs/{runId}/station": {
      post: {
        summary: "Run one station — THE ONLY OPERATION THAT SPENDS MONEY",
        description:
          "Brief and line are read off the run row; prior context is rebuilt from the station notes " +
          "in storage (the resume path). Body carries only what a person at the page could choose per " +
          "call. Execute loops: call it again while done is false.",
        parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  station: { type: "integer", minimum: 1, maximum: 11, description: "Defaults to the run's current_function" },
                  modelId: { type: "string", nullable: true },
                },
              },
            },
          },
        },
        responses: { "200": { description: "ok · text · usd · charged · files? · done? · blocking? · buildState? …" }, "400": { description: "Refused — budget spent, loop capped, model held, …" } },
      },
    },
    "/api/factory-v2/runs/{runId}/advance": {
      post: {
        summary: "Move the run's station label (senior work per 0003 — an RLS refusal is reported, not silent)",
        parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["station"], properties: { station: { type: "integer", minimum: 1, maximum: 11 } } } } } },
        responses: { "200": { description: "ok" }, "400": { description: "Refused" } },
      },
    },
    "/api/factory-v2/runs/{runId}/decision": {
      post: {
        summary: "Record a decision point (a run event — never a Factory gate)",
        parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["decisionId", "station"], properties: { decisionId: { type: "string" }, station: { type: "integer" } } } } } },
        responses: { "200": { description: "ok" }, "400": { description: "Refused" } },
      },
    },
    "/api/factory-v2/runs/{runId}/send-back": {
      post: {
        summary: "Refuse at Confirm — the reason is mandatory and becomes an open item",
        parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["station", "reason"], properties: { station: { type: "integer" }, reason: { type: "string" } } } } } },
        responses: { "200": { description: "ok" }, "400": { description: "Refused" } },
      },
    },
    "/api/factory-v2/runs/{runId}/correct": {
      post: {
        summary: "Replace a station's output with the caller's words; downstream is rebuilt from it",
        parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["station", "text"], properties: { station: { type: "integer" }, text: { type: "string" } } } } } },
        responses: { "200": { description: "ok" }, "400": { description: "Refused" } },
      },
    },
    "/api/factory-v2/runs/{runId}/finish": {
      post: {
        summary: "Close the run (status: done)",
        parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        responses: { "200": { description: "ok" }, "400": { description: "Refused" } },
      },
    },
    "/api/factory-v2/runs/{runId}/package": {
      post: {
        summary: "Pack the git-ready archive from storage and return a signed download URL",
        parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        responses: { "200": { description: "ok · filename · url · bytes" }, "400": { description: "Refused" } },
      },
    },
  },
} as const;
