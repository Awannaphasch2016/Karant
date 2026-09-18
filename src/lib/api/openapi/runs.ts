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
  "/api/v1/runs/{runId}/note/{station}": {
    parameters: [
      { name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      { name: "station", in: "path", required: true, schema: { type: "integer", minimum: 1, maximum: 11 } },
    ],
    get: {
      summary: "A freshly signed link to one station's note",
      description:
        "Presigned links live fifteen minutes, so a link signed when a page rendered has usually expired before a reader " +
        "opens the station. This mints one at the moment it is needed. The caller names a run and a station NUMBER, never " +
        "an object key: the key is read from workflow_artifacts through the caller's own client, so RLS decides what exists. " +
        "A station that has not run, and a run the caller cannot see, are the same answer — no note is stored.",
      responses: {
        "200": { description: "ok — `url` is valid for fifteen minutes", content: { "application/json": { schema: { $ref: "#/components/schemas/Result" } } } },
        "400": { description: "No note stored for that station, or it is not visible", content: { "application/json": { schema: { $ref: "#/components/schemas/Result" } } } },
        "401": { description: "No or invalid bearer token" },
      },
    },
  },
  "/api/v1/runs/{runId}/artifact/{artifactId}": {
    parameters: [
      { name: "runId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
      { name: "artifactId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
    ],
    get: {
      summary: "A freshly signed link to one file the run produced",
      description:
        "The same fifteen-minute problem as the note above, for the files a run hands over: the conversation page signed " +
        "them while it rendered, and a finished run never re-renders, so every Download on a page left open failed. The " +
        "caller names an artifact ID, never an object key — signing uses Karant's credentials rather than the reader's, so " +
        "a caller-supplied key would be an oracle over the bucket. The row is read through the caller's own client and must " +
        "belong to the run named, so a row the reader cannot see is simply not there.",
      responses: {
        "200": { description: "ok — `url` is valid for fifteen minutes", content: { "application/json": { schema: { $ref: "#/components/schemas/Result" } } } },
        "400": { description: "No such file on that run, or it is not visible", content: { "application/json": { schema: { $ref: "#/components/schemas/Result" } } } },
        "401": { description: "No or invalid bearer token" },
      },
    },
  },
};
