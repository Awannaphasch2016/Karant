/**
 * OpenAPI fragment for `/api/v1/ask/...` — the ask cluster. Hand-written and
 * kept beside the routes, same posture as `v2-openapi.ts`: if a route and this
 * disagree, the fix is one commit touching both.
 */

const UNAUTHORIZED = { description: "No or invalid bearer token" } as const;
const PROJECT_IDS = {
  type: "object",
  required: ["projectIds"],
  properties: {
    projectIds: { type: "array", items: { type: "string", format: "uuid" }, description: "Projects of ONE client. An id this caller cannot see fails the whole call — nothing is silently dropped." },
  },
} as const;

export const paths = {
  "/api/v1/ask": {
    post: {
      summary: "Ask a question of a client's documents",
      description:
        "Coverage gate BEFORE retrieval; three states, never two: answered (verbatim quote + resolvable anchor), " +
        "silent (documents indexed, do not address it), absent (names the file never uploaded). Unresolvable " +
        "citations are dropped, not rendered. Calls a model and is metered to usage_ledger.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["projectIds", "question"],
              properties: {
                projectIds: PROJECT_IDS.properties.projectIds,
                question: { type: "string" },
                modelOverride: { type: "string", nullable: true, description: "For this question only; writes nothing to ai_settings." },
                demo: { type: "boolean", description: "A request, not a grant — the server decides from its own environment." },
                language: { type: "string", enum: ["en", "th", "auto"], description: "Prose language. Quotations are never translated." },
                attachments: {
                  type: "array", maxItems: 5,
                  items: { type: "object", required: ["name", "text"], properties: { name: { type: "string" }, text: { type: "string" } } },
                  description: "Text from POST /api/v1/ask/attachments. Reference material for this question; never joins the corpus and never satisfies the gate.",
                },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "kind: answered | silent | absent | pending — see AskResult in src/lib/answer/ask.ts" },
        "400": { description: "kind: error — a sentence a person can act on" },
        "401": UNAUTHORIZED,
      },
    },
  },
  "/api/v1/ask/export": {
    post: {
      summary: "Render an answer as Markdown with its provenance appendix",
      requestBody: { required: true, content: { "application/json": { schema: { type: "object", description: "The answered AskResult fields plus projects[] {id,name}" } } } },
      responses: { "200": { description: "ok · markdown" }, "401": UNAUTHORIZED },
    },
  },
  "/api/v1/ask/demo-mode": {
    get: {
      summary: "Whether this deployment grants demo mode",
      responses: { "200": { description: "ok · allowed: boolean" }, "401": UNAUTHORIZED },
    },
  },
  "/api/v1/ask/blueprint": {
    post: {
      summary: "Build the 'what has to be built' document (HTML)",
      description: "One model call, metered. Every requirement carries a quote validated against the passages sent; one that cannot be found is dropped and counted.",
      requestBody: { required: true, content: { "application/json": { schema: PROJECT_IDS } } },
      responses: { "200": { description: "ok · html · requirements · dropped · openDecisions · usd · evidence · retrieved · proposed · denseProbes · probes" }, "400": { description: "ok:false · message" }, "401": UNAUTHORIZED },
    },
  },
  "/api/v1/ask/sprint-plan": {
    post: {
      summary: "Build the 'sprint by sprint' document (HTML)",
      description: "Two model calls, metered. The second sees only surviving refs, so it cannot invent an obligation.",
      requestBody: { required: true, content: { "application/json": { schema: PROJECT_IDS } } },
      responses: { "200": { description: "ok · html · sprints · requirements · criteria · tracedCriteria · uncovered · blockedSprints · openDecisions · dropped · evidence · retrieved · usd" }, "400": { description: "ok:false · message" }, "401": UNAUTHORIZED },
    },
  },
  "/api/v1/ask/attachments": {
    post: {
      summary: "Extract the text of a file to attach to ONE question",
      description: "multipart/form-data, field `file` (.docx .xlsx .pdf .txt .md .csv .json .html .log, ≤ 8 MB, text capped at 40,000 characters). Nothing is persisted.",
      requestBody: { required: true, content: { "multipart/form-data": { schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" } } } } } },
      responses: { "200": { description: "ok · attachment {name, text, kept, chars, truncated}" }, "400": { description: "ok:false · message" }, "401": UNAUTHORIZED },
    },
  },
};
