import type { OpenApiFragment } from "./index";

/**
 * OpenAPI fragment for `/api/v1/line/...` — the LINE webhook.
 *
 * This is the one path in the document that is NOT bearer-authed: LINE signs
 * the raw body with the channel secret (`x-line-signature`, HMAC-SHA256
 * base64) and the route verifies it itself. `security: []` says so rather
 * than letting the document imply a token that would be ignored. Phase 1
 * records events and sends nothing.
 */

export const paths: OpenApiFragment["paths"] = {
  "/api/v1/line/webhook": {
    post: {
      summary: "LINE Messaging API webhook — signature-authed, Phase 1 records events and sends NOTHING",
      description:
        "Called by LINE, not by API clients. Authenticates by HMAC-SHA256 over the raw body " +
        "(`x-line-signature`), never by bearer token. A bad or absent signature is 401; an unset " +
        "LINE_CHANNEL_SECRET is 503. Events (message/follow/unfollow) are recorded to the process log; " +
        "durable capture is a named Phase-2 gap.",
      security: [],
      parameters: [
        {
          name: "x-line-signature",
          in: "header",
          required: true,
          schema: { type: "string" },
          description: "base64 HMAC-SHA256 of the raw request body under the channel secret",
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                destination: { type: "string" },
                events: { type: "array", items: { type: "object" } },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "ok — events recorded (always 200 after a verified parse; LINE retries non-2xx)" },
        "400": { description: "signed but unparseable body" },
        "401": { description: "signature absent or wrong" },
        "503": { description: "LINE_CHANNEL_SECRET not configured" },
      },
    },
  },
};
