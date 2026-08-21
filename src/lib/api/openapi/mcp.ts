import type { OpenApiFragment } from "./index";

/**
 * OpenAPI fragment for `/api/v1/mcp/...` — MCP connections. The creation
 * response is the ONLY place the `krnt_v1.…` token ever appears: the column
 * behind it is unreadable (0041) and no route lists or re-reads it.
 */

const RESULT = { $ref: "#/components/schemas/Result" };
const R = {
  refused: { description: "Refused, with a sentence", content: { "application/json": { schema: RESULT } } },
  unauthorized: { description: "No or invalid bearer token" },
};

export const paths: OpenApiFragment["paths"] = {
  "/api/v1/mcp/connections": {
    post: {
      summary: "Issue an MCP connection — the token is returned ONCE, here, and never again",
      description:
        "Re-authenticates with the caller's password to open a separate Supabase session family " +
        "(the browser's refresh token must never be shared with a second process). The project's " +
        "captcha applies to that sign-in; a captcha refusal is reported as such, not as a bad password.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["label", "password"],
              properties: {
                label: { type: "string" },
                password: { type: "string", format: "password" },
                captchaToken: { type: "string" },
                ttlDays: { type: "integer", description: "One of the TTL choices in src/lib/mcp/ttl.ts; absent means never" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "ok · connection {id, label} · token (krnt_v1.…, shown once)",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["ok", "connection", "token"],
                properties: {
                  ok: { type: "boolean" },
                  connection: { type: "object", properties: { id: { type: "string", format: "uuid" }, label: { type: "string" } } },
                  token: { type: "string" },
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
  "/api/v1/mcp/connections/{id}": {
    delete: {
      summary: "Revoke a connection and end its Supabase session (mcp_revoke)",
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
      responses: { "200": { description: "ok" }, "400": R.refused, "401": R.unauthorized },
    },
  },
  "/api/v1/mcp/connections/sweep": {
    post: {
      summary: "Retire the caller's own expired connections through the revoke path",
      responses: { "200": { description: "ok · swept" }, "401": R.unauthorized },
    },
  },
};
