import type { OpenApiFragment } from "./index";

/**
 * OpenAPI fragment for `/api/v1/admin/...` — people and AI settings. Kept
 * beside the routes by hand; if a route and this disagree, fix both.
 */

const RESULT = { $ref: "#/components/schemas/Result" };
const R = {
  ok: { description: "ok · message", content: { "application/json": { schema: RESULT } } },
  refused: { description: "Refused, with a sentence", content: { "application/json": { schema: RESULT } } },
  unauthorized: { description: "No or invalid bearer token" },
};
const uuid = (name: string) => ({ name, in: "path", required: true, schema: { type: "string", format: "uuid" } });
const json = (schema: unknown) => ({ required: true, content: { "application/json": { schema } } });

export const paths: OpenApiFragment["paths"] = {
  "/api/v1/admin/members": {
    post: {
      summary: "Add a person to the organisation by the email they registered with (0040)",
      description:
        "not_available deliberately covers no-such-account, unconfirmed and belongs-elsewhere, " +
        "so this is not an account oracle. orgId defaults to the first org the token belongs to. " +
        "Sends NO email: only the /admin/members form emails the person it adds, and " +
        "POST /api/v1/admin/onboard returns that email as a draft.",
      requestBody: json({
        type: "object",
        required: ["email", "role"],
        properties: {
          orgId: { type: "string", format: "uuid" },
          email: { type: "string", format: "email" },
          role: { type: "string", enum: ["owner", "manager", "senior", "junior"] },
        },
      }),
      responses: { "200": R.ok, "400": R.refused, "401": R.unauthorized },
    },
  },
  "/api/v1/admin/onboard": {
    post: {
      summary: "Onboard a person: add through 0040 and DRAFT the welcome email — never send it",
      description:
        "Adds by registered email (same machinery and same not_available privacy answer as " +
        "/admin/members), then returns {subject, body} drafts in en and th plus a `manual` list " +
        "of what a person must still do, and `welcome`: the HTML email the /admin/members form " +
        "sends, built from the organisation's member_added template or Karant's default (English). No mail is sent by this " +
        "route; sending stays behind the human gate. orgId defaults to the first org the token belongs to.",
      requestBody: json({
        type: "object",
        required: ["email", "role"],
        properties: {
          orgId: { type: "string", format: "uuid" },
          email: { type: "string", format: "email" },
          role: { type: "string", enum: ["owner", "manager", "senior", "junior"] },
        },
      }),
      responses: {
        "200": {
          description: "ok · status · message · email{en,th}{subject,body} · welcome{to,subject,html,replyTo,source} · manual[]",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  ok: { type: "boolean" },
                  status: { type: "string" },
                  message: { type: "string" },
                  email: {
                    type: "object",
                    nullable: true,
                    additionalProperties: {
                      type: "object",
                      properties: { subject: { type: "string" }, body: { type: "string" } },
                    },
                  },
                  welcome: {
                    type: "object",
                    nullable: true,
                    description:
                      "Null when the add did not succeed (ok:false), when NEXT_PUBLIC_APP_URL is unset or not a bare " +
                      "http(s) origin (no path, e.g. https://karant-ai.vercel.app), or when a value it needs " +
                      "(the template, the organisation, the caller's email) could not be read.",
                    properties: {
                      to: { type: "string" },
                      subject: { type: "string" },
                      html: { type: "string" },
                      replyTo: { type: "string" },
                      source: { type: "string", enum: ["saved", "default", "default_because_saved_invalid"] },
                    },
                  },
                  manual: { type: "array", items: { type: "string" } },
                },
              },
            },
          },
        },
        "400": R.refused,
        "401": R.unauthorized,
      },
    },
  },
  "/api/v1/admin/members/{userId}/role": {
    post: {
      summary: "Change a member's role — the clearance ladder and last-owner guard are 0003/0004's",
      parameters: [uuid("userId")],
      requestBody: json({
        type: "object",
        required: ["role"],
        properties: { role: { type: "string", enum: ["owner", "manager", "senior", "junior"] } },
      }),
      responses: { "200": R.ok, "400": R.refused, "401": R.unauthorized },
    },
  },
  "/api/v1/admin/assignments": {
    get: {
      summary: "Projects one member is assigned to, as org_member_projects() answers it",
      parameters: [{ name: "user", in: "query", required: true, schema: { type: "string", format: "uuid" } }],
      responses: { "200": { description: "ok · projects[]" }, "400": R.refused, "401": R.unauthorized },
    },
    put: {
      summary: "Assign or unassign a member on a project",
      requestBody: json({
        type: "object",
        required: ["userId", "projectId", "assigned"],
        properties: {
          userId: { type: "string", format: "uuid" },
          projectId: { type: "string", format: "uuid" },
          assigned: { type: "boolean" },
        },
      }),
      responses: { "200": R.ok, "400": R.refused, "401": R.unauthorized },
    },
  },
  "/api/v1/admin/join-requests/{id}/decision": {
    post: {
      summary: "Approve or deny a join request — admin and owner, not manager (0004, org_decide_join)",
      parameters: [uuid("id")],
      requestBody: json({
        type: "object",
        required: ["approve", "role"],
        properties: {
          approve: { type: "boolean" },
          role: { type: "string", enum: ["owner", "manager", "senior", "junior"] },
          email: { type: "string", description: "Echoed into the confirmation sentence only" },
        },
      }),
      responses: { "200": R.ok, "400": R.refused, "401": R.unauthorized },
    },
  },
  "/api/v1/admin/ai/components/{componentId}/model": {
    put: {
      summary: "Set the org's model for one AI component (set_ai_model_acknowledged, 0023)",
      parameters: [{ name: "componentId", in: "path", required: true, schema: { type: "string" } }],
      requestBody: json({
        type: "object",
        required: ["modelId"],
        properties: {
          modelId: { type: "string" },
          acknowledgedNoticeVersion: {
            type: "string",
            description: "Required when the provider adds a sub-processor; must equal the current notice version",
          },
        },
      }),
      responses: { "200": R.ok, "400": R.refused, "401": R.unauthorized },
    },
    delete: {
      summary: "Revert one component to the catalogue default",
      parameters: [{ name: "componentId", in: "path", required: true, schema: { type: "string" } }],
      responses: { "200": R.ok, "400": R.refused, "401": R.unauthorized },
    },
  },
  "/api/v1/admin/ai/components/{componentId}/options": {
    get: {
      summary: "Models the catalogue offers for one component",
      parameters: [{ name: "componentId", in: "path", required: true, schema: { type: "string" } }],
      responses: { "200": { description: "ok · options[] {id, label, provider, note, readiness}" }, "401": R.unauthorized },
    },
  },
  "/api/v1/admin/ai/providers": {
    get: {
      summary: "Which providers have credentials on this deployment — presence only, never a value",
      responses: { "200": { description: "ok · providers {providerId: boolean}" }, "401": R.unauthorized },
    },
  },
  "/api/v1/admin/email-templates": {
    get: {
      summary: "One organisation's emails (0084), Karant's defaults filled in, and whether the caller may edit them",
      parameters: [{ name: "orgId", in: "query", required: false, schema: { type: "string", format: "uuid" } }],
      responses: {
        "200": {
          description:
            "ok · { orgId, canEdit, templates: [{ key, subject, html, isDefault, updatedAt, updatedByMe }], " +
            "myEmail, testsLeft, testLimit } — testsLeft is the caller's own test emails left in 24 hours (0085)",
        },
        "401": R.unauthorized,
      },
    },
    post: {
      summary: "Save or reset one of an organisation's email templates — its Owner or Admin only, decided by RLS",
      description:
        "`{ op: \"save\", key, subject, html, orgId? }` or `{ op: \"reset\", key, orgId? }`; orgId defaults to the " +
        "first organisation the token belongs to. A save is refused before the database when the template breaks " +
        "its own rules: a required placeholder missing from the body, an unknown or dotless placeholder, a script, " +
        "or a subject with a line break. Anyone who is not that organisation's Owner or Admin gets a refusal, " +
        "never a silent no-op. There is deliberately NO \"test\" op: sending a test emails any address, so only " +
        "a person pressing Send test in the /admin editor may do it (0085, 10 per person per 24 hours).",
      responses: { "200": { description: "ok or refused — see `ok` and `message`" }, "401": R.unauthorized },
    },
  },
};
