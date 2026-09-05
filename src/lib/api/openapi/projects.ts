/**
 * OpenAPI fragment for `/api/v1/projects/...` — hand-written beside the
 * routes it describes, same posture as `src/lib/factory/v2-openapi.ts`.
 */
const RESULT = { $ref: "#/components/schemas/Result" };
const UNAUTH = { description: "No or invalid bearer token" };
const RECAL =
  "ok · needed · embedded · remaining (counted after the writes, null if unreadable) · documentsScanned · findings · message. " +
  "Embedding is metered to usage_ledger and bounded per call; `remaining` says whether to call again.";

export const paths = {
  "/api/v1/projects": {
    post: {
      summary: "Create a project, and a new client if one is named",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["projectName"],
              properties: {
                projectName: { type: "string", minLength: 2, maxLength: 160 },
                clientId: { type: "string", format: "uuid", description: "An existing client; omit to create one" },
                newClientName: { type: "string", minLength: 2, maxLength: 160, description: "Used when clientId is absent" },
              },
            },
          },
        },
      },
      responses: { "200": { description: "ok · projectId" }, "400": { description: "Refused — message says why", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
  },
  "/api/v1/projects/{id}": {
    parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
    patch: {
      summary: "Rename, archive or unarchive a project",
      description: "The slug never changes on a rename. Archiving destroys nothing and is reversible.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["action"],
              properties: {
                action: { type: "string", enum: ["rename", "archive", "unarchive"] },
                name: { type: "string", minLength: 2, maxLength: 200, description: "Required for rename" },
              },
            },
          },
        },
      },
      responses: { "200": { description: "ok" }, "400": { description: "Refused — message says why", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
    delete: {
      summary: "Delete a project outright — cascades through fifteen tables; usage_ledger stays",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["expectedName"],
              properties: { expectedName: { type: "string", description: "Must equal the project's current name — the confirmation" } },
            },
          },
        },
      },
      responses: { "200": { description: "ok" }, "400": { description: "Refused — wrong name, invisible project, or clearance below what `del on projects` needs", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
  },
  "/api/v1/projects/{id}/recalibrate": {
    parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
    post: {
      summary: "Embed unembedded chunks (bounded) and re-scan every document — METERED",
      responses: { "200": { description: RECAL }, "400": { description: "Stopped early — message says where", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
  },
  "/api/v1/projects/{id}/documents/{documentId}": {
    parameters: [
      { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      { name: "documentId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
    ],
    delete: {
      summary: "Remove a document and everything derived from it; the ledger and stored bytes stay",
      responses: { "200": { description: "ok · filename" }, "400": { description: "Refused — gone, invisible, or below clearance. A refused delete is reported, never counted as done", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
  },
  "/api/v1/projects/{id}/documents/{documentId}/recalibrate": {
    parameters: [
      { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      { name: "documentId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
    ],
    post: {
      summary: "Embed and re-scan one document — METERED",
      responses: { "200": { description: RECAL }, "400": { description: "Stopped early — message says where", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
  },
};
