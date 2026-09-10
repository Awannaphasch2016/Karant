/**
 * DOES IT ACTUALLY RUN, ON THE DEPLOYED APP? Delete with the other probes.
 *
 * -----------------------------------------------------------------------------
 * WHY A THIRD PROBE, WHEN TWO ALREADY EXIST
 * -----------------------------------------------------------------------------
 *
 * `function_count: 2` in the sync payload proves REGISTRATION. It does not prove
 * EXECUTION, and the two are indistinguishable from outside — which is the shape
 * of every failure this integration has produced so far. Vercel's Deployment
 * Protection, a wrong signing key, an env var changed without a redeploy: all
 * three leave an app that looks correctly configured and never runs a step.
 *
 * -----------------------------------------------------------------------------
 * CRON, NOT AN EVENT, AND THAT IS THE POINT
 * -----------------------------------------------------------------------------
 *
 * Sending an event needs an Event Key for the environment. A cron trigger fires
 * itself, so this proves the round trip with no credential in anybody's hands:
 * Inngest reaches /api/inngest, the handler executes, steps run, a result comes
 * back. If Deployment Protection were still blocking the path this function
 * would never appear in the run history at all.
 *
 * DELETE IT once you have seen it run. It fires every five minutes forever
 * otherwise, and it exists to answer one question.
 *
 * -----------------------------------------------------------------------------
 * IT REPORTS THE THINGS THAT WERE ACTUALLY HARD TO FIND OUT
 * -----------------------------------------------------------------------------
 *
 * Which Inngest environment am I in? Which Vercel deployment and branch? Is this
 * cloud mode or dev mode? Each of those cost a round trip through a dashboard
 * today, and each is a line in the returned object.
 *
 * NO KEY VALUE IS EVER RETURNED. Only whether one is present. The return value
 * is written to Inngest's run history, which is a third party's storage.
 */
import { inngest } from "./client";
import { estimateStationUsd } from "@/lib/factory/spend-estimate";
import { FUNCTION_IDS } from "@/lib/factory/v2-model";

export const deployedProbe = inngest.createFunction(
  {
    id: "phase1-deployed-probe",
    name: "Phase 1 — does it actually run?",
    triggers: [{ cron: "*/5 * * * *" }],
  },
  async ({ step }) => {
    /*
      STEP ONE — can the deployed runtime reach src/lib/factory/?

      Proved locally already, and locally is not the question. Inngest was chosen
      over Cloudflare Workflows precisely because the station code stays in this
      deployment and is imported rather than copied, so this is the claim that
      most needs to be true somewhere real.
    */
    const factory = await step.run("import-from-factory", async () => {
      const decision = estimateStationUsd(4000, 1200, { inPerMTok: 1, outPerMTok: 5 });
      const execute = estimateStationUsd(4000, 16000, { inPerMTok: 1, outPerMTok: 5 });
      return {
        importWorks: execute > decision,
        stationCount: FUNCTION_IDS.length,
        decisionUsd: Number(decision.toFixed(4)),
        executeUsd: Number(execute.toFixed(4)),
      };
    });

    /*
      STEP TWO — a second step, so this proves a MULTI-step run rather than one
      invocation. Each step is its own function invocation; if the handler could
      only be entered once, the second would never report.

      Everything here is a boolean or a public identifier. Never a key.
    */
    const where = await step.run("where-am-i", async () => ({
      inngestEnv: process.env.INNGEST_ENV ?? "(unset — falls through to the branch)",
      vercelBranch: process.env.VERCEL_GIT_COMMIT_REF ?? "(none)",
      vercelEnv: process.env.VERCEL_ENV ?? "(not on vercel)",
      commit: (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "(none)",
      devMode: process.env.INNGEST_DEV ?? "(unset — cloud mode)",
      hasEventKey: Boolean(process.env.INNGEST_EVENT_KEY),
      hasSigningKey: Boolean(process.env.INNGEST_SIGNING_KEY),
      supabaseHost: (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/^https?:\/\//, "").split(".")[0]
        || "(unset)",
    }));

    /*
      No verdict. This returns what happened and the reader decides — the same
      rule the other probes follow. A green run here means two steps executed on
      a deployed app; it says nothing about whether a chain would work, because
      nothing here touches a database or holds a principal.
    */
    return { factory, where, ranAt: "see the run history timestamp" };
  },
);
