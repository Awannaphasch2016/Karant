/**
 * OpenAPI 3 fragment for the two run-file routes that OUTLIVED Factory V1.
 * The Factory itself was cut in change/cut-v1-factory; attachments and builds
 * stayed because Factory V2 uses both (BuildPanel · the attach action). The
 * `/api/v1/factory/` path prefix is now a MISNOMER, renamed in the semantic sweep
 * gate loop over a bearer token. Hand-written beside the routes it describes;
 * if a route and this disagree, one of them is wrong and the fix touches both.
 *
 * Every operation runs under RLS as the token's user. Gates 2 and 4 call a
 * model and are metered to usage_ledger. Everything produced is a draft.
 */

import type { OpenApiFragment } from "./index";

const RESULT = { $ref: "#/components/schemas/Result" } as const;
const RUN_ID = {
  name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" },
} as const;
const RESPONSES = {
  "200": { description: "ok", content: { "application/json": { schema: RESULT } } },
  "400": { description: "Refused — message is a sentence a person can act on", content: { "application/json": { schema: RESULT } } },
  "401": { description: "No or invalid bearer token" },
} as const;
const json = (schema: unknown) => ({ required: true, content: { "application/json": { schema } } });
const TARGET = { type: "object", properties: { target: { type: "integer", minimum: 1, maximum: 7 } } };
const BRIEF = {
  type: "object",
  required: ["prompt", "filename"],
  properties: {
    prompt: { type: "string", minLength: 8, maxLength: 4000 },
    filename: { type: "string", description: "Output filename; no whitespace; a supported extension" },
    inputs: { type: "string", description: "key=value lines, one per line" },
  },
};

export const paths: OpenApiFragment["paths"] = {
  "/api/v1/factory/runs/{runId}/attachments": {
    post: {
      summary: "Attach a file to the brief (never a corpus document; never quotable). 4 MB ceiling",
      parameters: [RUN_ID],
      requestBody: json({
        type: "object",
        required: ["filename", "contentBase64"],
        properties: {
          filename: { type: "string" },
          mediaType: { type: "string" },
          contentBase64: { type: "string", format: "byte" },
        },
      }),
      responses: { ...RESPONSES, "200": { description: "ok · id" } },
    },
    delete: {
      summary: "Detach an attachment",
      parameters: [RUN_ID],
      requestBody: json({ type: "object", required: ["attachmentId"], properties: { attachmentId: { type: "string", format: "uuid" } } }),
      responses: RESPONSES,
    },
  },
  "/api/v1/factory/runs/{runId}/builds": {
    post: {
      summary: "Build the stage-4 files in Karant's own process and store build.log. A failed build is not a failed request",
      parameters: [RUN_ID],
      responses: RESPONSES,
    },
    get: {
      summary: "The build log: {log} built · {log:null, unavailable} cannot build here · null not attempted",
      parameters: [RUN_ID],
      responses: { "200": { description: "BuildLog or null" }, "401": { description: "No or invalid bearer token" } },
    },
  },
};
