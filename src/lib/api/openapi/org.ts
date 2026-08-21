/** OpenAPI fragment for `/api/v1/org/...` — onboarding. */
const RESULT = { $ref: "#/components/schemas/Result" };
const UNAUTH = { description: "No or invalid bearer token" };

export const paths = {
  "/api/v1/org": {
    post: {
      summary: "Create the caller's organisation, or return the one they already belong to",
      requestBody: {
        required: true,
        content: { "application/json": { schema: { type: "object", required: ["name"], properties: { name: { type: "string", minLength: 2, maxLength: 120 } } } } },
      },
      responses: { "200": { description: "ok · orgId" }, "400": { description: "Refused — message says why", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
  },
  "/api/v1/org/join-requests": {
    post: {
      summary: "Ask to join an organisation by slug",
      description:
        "The answer is the same whether or not that slug exists, and whether or not an earlier request is still pending (0042, 0045). " +
        "The approval queue absorbs a lucky guess; this endpoint cannot be used to enumerate customers.",
      requestBody: {
        required: true,
        content: { "application/json": { schema: { type: "object", required: ["slug"], properties: { slug: { type: "string" }, note: { type: "string" } } } } },
      },
      responses: { "200": { description: "ok — sent" }, "400": { description: "Refused — already a member, or not signed in", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
    delete: {
      summary: "Withdraw your own join request",
      requestBody: {
        required: true,
        content: { "application/json": { schema: { type: "object", required: ["requestId"], properties: { requestId: { type: "string", format: "uuid" } } } } },
      },
      responses: { "200": { description: "ok" }, "400": { description: "Refused", content: { "application/json": { schema: RESULT } } }, "401": UNAUTH },
    },
  },
};
