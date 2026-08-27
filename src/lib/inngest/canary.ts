/**
 * THE CANARY FOR QUESTION 4. Delete with `probe.ts`.
 *
 * The probe parks six runs at a `waitForEvent` under `concurrency: { limit: 2 }`
 * and all six report Running, which reads as "waiting does not hold a slot".
 * That reading has a second explanation which would look identical: the Dev
 * Server might not enforce function concurrency at all.
 *
 * This function distinguishes them. Its step BLOCKS for real, so if enforcement
 * works, no more than two can be Running at once. If six run together here too,
 * enforcement is absent and the probe's result says nothing.
 */
import { inngest } from "./client";

export const concurrencyCanary = inngest.createFunction(
  {
    id: "phase1-concurrency-canary",
    name: "Phase 1 — concurrency canary",
    triggers: [{ event: "karant/canary.requested" }],
    concurrency: { limit: 2 },
  },
  async ({ step }) => {
    await step.run("occupy-a-slot", async () => {
      await new Promise((r) => setTimeout(r, 15_000));
      return "done";
    });
    return { occupied: true };
  },
);
