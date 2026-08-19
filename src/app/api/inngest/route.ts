/**
 * Where Inngest reaches this application.
 *
 * -----------------------------------------------------------------------------
 * maxDuration IS STATED, NOT INHERITED
 * -----------------------------------------------------------------------------
 *
 * Every other route and server action in this repository takes Vercel's default,
 * whatever it currently is — nobody chose it. A station is a model call that can
 * run for a minute or more, and a truncated request is a paid pass lost with no
 * resumption, so the number belongs in the file rather than in a platform
 * default that can change underneath it.
 *
 * Each Inngest step is its own invocation, so this bounds a STEP and never a
 * whole run. And since `CHAINS.md` section 1.4 a chain does not park at a gate
 * at all — the run ENDS there and opening the gate starts a new one — so a
 * gate held open for three weeks consumes nothing anywhere, not merely here.
 *
 * -----------------------------------------------------------------------------
 * THE SIGNATURE IS THE AUTHENTICATION
 * -----------------------------------------------------------------------------
 *
 * `serve` rejects any request not signed with `INNGEST_SIGNING_KEY`, so this
 * endpoint being public is not the same as it being open. Two consequences worth
 * knowing before anybody debugs it:
 *
 *   · a WRONG signing key does not error anywhere a person is looking. The
 *     functions simply never run. `.env.example` lists this among four failure
 *     modes of this integration that all present as silence.
 *   · Vercel's Deployment Protection blocks Inngest from reaching this path at
 *     all, and the post-deploy sync then fails without reporting anything.
 */
import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import { platformProbe } from "@/lib/inngest/probe";
import { concurrencyCanary } from "@/lib/inngest/canary";
import { deployedProbe } from "@/lib/inngest/deployed-probe";

export const maxDuration = 300;

export const { GET, POST, PUT } = serve({
  client: inngest,
  /* Phase 1 only. `probe.ts` says why it is written to be deleted. */
  functions: [platformProbe, concurrencyCanary, deployedProbe],
});
