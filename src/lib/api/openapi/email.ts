import type { OpenApiFragment } from "./index";

/**
 * OpenAPI fragment for `/api/v1/email/...` — the Resend webhook, #175.
 *
 * Like the LINE webhook, this path is NOT bearer-authed: Resend signs through
 * Svix (`svix-id`, `svix-timestamp`, `svix-signature`) and the route verifies
 * the raw body itself. `security: []` says so rather than letting the document
 * imply a token that would be ignored.
 */

export const paths: OpenApiFragment["paths"] = {
  "/api/v1/email/webhook": {
    post: {
      summary: "Resend delivery events — signature-authed, recorded to the process log",
      description:
        "Called by Resend, not by API clients. Authenticates by the Svix signature over the raw body, " +
        "never by bearer token: HMAC-SHA256 of `${svix-id}.${svix-timestamp}.${body}` under the base64-decoded " +
        "`whsec_` secret, within five minutes of `svix-timestamp`. An unset RESEND_WEBHOOK_SECRET is 503; any " +
        "failed verification is 401 with one answer whatever the reason. A verified event is logged as one " +
        "RESEND_EVENT line without the recipient address or subject; durable storage is a named next step.",
      security: [],
      parameters: [
        { name: "svix-id", in: "header", required: true, schema: { type: "string" }, description: "the message id; signed" },
        { name: "svix-timestamp", in: "header", required: true, schema: { type: "string" }, description: "seconds since the epoch; signed, and checked against a five-minute window" },
        { name: "svix-signature", in: "header", required: true, schema: { type: "string" }, description: "space-separated `v1,<base64>` entries" },
      ],
      responses: {
        "200": { description: "verified and recorded" },
        "400": { description: "verified, but not an event this route can read" },
        "401": { description: "not verified" },
        "503": { description: "RESEND_WEBHOOK_SECRET is not set on this deployment" },
      },
    },
  },
};
