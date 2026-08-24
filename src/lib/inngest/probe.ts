/**
 * PHASE 1 PROBE. Delete this once the questions below are answered.
 *
 * `CHAINS.md` section 9 Phase 1 — "Prove the platform. Outside the chain
 * entirely." This function exists to answer four questions by being run, not by
 * being read, and it is written to be deleted rather than extended.
 *
 * -----------------------------------------------------------------------------
 * IT CANNOT TOUCH ANY DATA, AND THAT IS STRUCTURAL
 * -----------------------------------------------------------------------------
 *
 * There is no Supabase client in this file and no import that reaches one. So a
 * probe running on a deployment pointed at any database cannot advance a run,
 * cannot open a gate, and cannot write a row — not because it is careful, but
 * because it has no way to.
 *
 * That matters more than usual here. Inngest environments isolate the SCHEDULER
 * and not the database: a Preview deploy gets a clean `preview` environment and
 * still writes wherever `NEXT_PUBLIC_SUPABASE_URL` points. A probe with a
 * database client would be one misconfigured variable away from driving real
 * runs, and the message it receives is a bare id that resolves against whatever
 * it is pointed at.
 *
 * -----------------------------------------------------------------------------
 * WHAT PHASE 1 DOES NOT COVER, AND WHY IT MOVED
 * -----------------------------------------------------------------------------
 *
 * Phase 1 originally also required a `waitForEvent` round-trip through a real
 * `run_gates` row. Reading that row needs the caged-agent route
 * (`src/lib/agent/session.ts`), which is Phase 3's work — building it here would
 * mean standing up Phase 3's authority model to tick Phase 1's box, and a probe
 * that holds a database credential is exactly what the section above refuses.
 *
 * So the round-trip is proved here against a plain event.
 *
 * RETIRED 2026-08-19, hours later. Anchoring it to a real gate row was moved to
 * Phase 3 and then made incoherent by `CHAINS.md` section 1.4: a gate never
 * waits, so there is no round-trip to anchor. Worse, `run_gates` is not the
 * table a V2 chain writes at all — `factory-v2/actions.ts` refuses it on
 * principle and records decisions as `run_events` instead.
 */
import { inngest } from "./client";
import { estimateStationUsd } from "@/lib/factory/spend-estimate";

/** How long the probe waits to be resumed before giving up. */
export const PROBE_WAIT = "10m";

/*
  THE SIGNATURE IS v4's, NOT v3's.

  Inngest 4 takes TWO arguments and carries the trigger inside the options as
  `triggers`. Nearly every example in circulation is v3's three-argument form
  — `createFunction(options, trigger, handler)` — which fails to compile here
  with "Expected 2 arguments, but got 3", naming the count and not the cause.
*/
export const platformProbe = inngest.createFunction(
  {
    id: "phase1-platform-probe",
    name: "Phase 1 — platform probe",
    triggers: [{ event: "karant/probe.requested" }],
    /*
      QUESTION 4, MADE DECIDABLE LOCALLY.

      A plan-tier concurrency limit lives in Inngest Cloud and the Dev Server has
      no account, so it cannot enforce one and running many probes locally proves
      nothing about a tier. FUNCTION-level concurrency is different: it is
      declared here, in code, and the Dev Server does enforce it.

      So set it to 2 and park more than 2. If every run still reports Running,
      waiting at a `waitForEvent` does NOT hold a concurrency slot.

      SUPERSEDED 2026-08-19, AND LEFT STANDING ON PURPOSE. `CHAINS.md` section
      1.4 decided that a run ENDS at a human gate rather than parking, so this
      question no longer decides the Inngest tier. It still decides the sandbox
      wait at station 9, where the park is a container build of minutes rather
      than a person of weeks. The measurement is kept because it was never
      completed: `canary.ts` showed the Dev Server does not enforce this, so
      neither answer here is evidence.
    */
    concurrency: { limit: 2 },
  },
  async ({ event, step }) => {
    /*
      QUESTION 1 — does a step execute at all, and can it import from
      src/lib/factory/? This is the whole reason Inngest was chosen over an
      orchestrator whose code lives somewhere else, so it is question one.
    */
    const imported = await step.run("import-from-factory", async () => {
      const decision = estimateStationUsd(4000, 1200, { inPerMTok: 1, outPerMTok: 5 });
      const execute = estimateStationUsd(4000, 16000, { inPerMTok: 1, outPerMTok: 5 });
      return { decision, execute, importWorks: execute > decision };
    });

    /*
      QUESTION 2 — how big is a realistic step payload?

      CHAINS.md section 1.1: the message is a pointer, never a payload. Inngest's
      total run state ceiling is 32 MB and its per-step output ceiling is 4 MB,
      which are the tightest of the three candidates. If this number is not tiny,
      payload has entered the control plane and the design has drifted.
    */
    const measured = await step.run("measure-payload", async () => {
      const pointer = { run_id: "00000000-0000-0000-0000-000000000000" };
      return {
        pointerBytes: Buffer.byteLength(JSON.stringify(pointer), "utf8"),
        eventBytes: Buffer.byteLength(JSON.stringify(event.data ?? {}), "utf8"),
      };
    });

    /*
      QUESTION 3 — does waitForEvent round-trip?

      NOT the human gate. It was, when this file was written, and section 1.4
      of `CHAINS.md` replaced that on 2026-08-19: a run now RETURNS at a gate and
      opening the gate starts a NEW run, because `waitForEvent` demands a timeout
      and any timeout on a human gate is a decision about how long a person may
      take.

      What it still proves is the mechanism — park, resume, continue — which is
      what the SANDBOX at station 9 needs, where the wait is a build. Returns
      null on timeout rather than throwing, so an unanswered wait is a value to
      handle and not a crash.

      QUESTION 4 — WHILE THIS IS WAITING, does it hold a concurrency slot? It
      was "the one that decides the plan tier" until section 1.4 stopped parking
      at gates. It now bears only on the sandbox wait. Cloudflare documents that waiting
      instances do not count; Inngest's limits are stated in CONCURRENT STEPS,
      which implies waiting is free but does not say so. Karant's chains are
      parked at gates most of their life — which section 1.4 made untrue. It is
      measured by running many of these at once, not read.
    */
    const resumed = await step.waitForEvent("await-resume", {
      event: "karant/probe.resumed",
      timeout: PROBE_WAIT,
      match: "data.probeId",
    });

    return {
      imported,
      measured,
      resumed: resumed ? "resumed" : "timed-out",
      /*
        No claim about the platform is made here. This returns what happened;
        whether it is good enough is a reading of the numbers, by a person.
      */
    };
  },
);
