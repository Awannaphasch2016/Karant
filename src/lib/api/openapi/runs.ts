/** OpenAPI fragment for `/api/v1/runs/...`. */
export const paths = {
  "/api/v1/runs/{runId}/stop": {
    parameters: [{ name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
    post: {
      summary: "Stop a live run — marks it abandoned; nothing is deleted",
      description:
        "Only queued, running or blocked_ask runs change. A vendor call already in flight still completes and is still billed; " +
        "the mark stops the next station. A finished run is refused so `done` is never rewritten.",
      responses: {
        "200": { description: "ok" },
        "400": { description: "Refused — not live, not visible, or below clearance", content: { "application/json": { schema: { $ref: "#/components/schemas/Result" } } } },
        "401": { description: "No or invalid bearer token" },
      },
    },
  },
};
