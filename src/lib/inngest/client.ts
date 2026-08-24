/**
 * The Inngest client. One per app, and the `id` is what Inngest calls the APP.
 *
 * -----------------------------------------------------------------------------
 * WHAT THIS IS AND IS NOT
 * -----------------------------------------------------------------------------
 *
 * `CHAINS.md` section 1: Inngest SCHEDULES. It does not run the workflow. Station
 * code executes on Vercel, in this deployment, importing `src/lib/factory/`
 * directly — Inngest POSTs to `/api/inngest` and the handler does the work. That
 * import is the entire reason it was chosen over Cloudflare Workflows, whose
 * Workers cannot reach this code without a second copy or a network round trip.
 *
 * -----------------------------------------------------------------------------
 * THE APP ID IS SHARED ACROSS EVERY DEPLOYMENT IN AN ENVIRONMENT
 * -----------------------------------------------------------------------------
 *
 * Syncing registers this app against a serve URL. Two deployments syncing the
 * same id into the same environment means the LAST one owns it — which is fine
 * for Production, and is the known cost of pointing every Vercel Preview at one
 * custom `preview` environment rather than at per-branch ones. `.env.example`
 * records that decision and what it costs.
 *
 * -----------------------------------------------------------------------------
 * NO CREDENTIAL IS CONSTRUCTED HERE
 * -----------------------------------------------------------------------------
 *
 * `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` are read from the environment by
 * the SDK. They are never passed in code, never logged, and never reach the
 * browser — neither is `NEXT_PUBLIC_`, and `npm run guards` fails the build if a
 * secret appears in the client bundle.
 */
import { Inngest } from "inngest";

export const inngest = new Inngest({ id: "karant" });
