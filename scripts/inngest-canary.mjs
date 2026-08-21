#!/usr/bin/env node
/**
 * FIRE THE CONCURRENCY CANARY AT INNGEST CLOUD — CHAINS.md §9 Phase 1, question 4.
 *
 * =============================================================================
 * THE QUESTION, AND WHY IT IS STILL OPEN
 * =============================================================================
 *
 * "Does waiting hold a concurrency slot?" is recorded as **UNANSWERABLE**, not
 * unanswered, and a canary is why:
 *
 *   Six probes parked at `waitForEvent` under `concurrency: { limit: 2 }` and
 *   all six reported Running, which reads as "waiting is free". A second
 *   explanation looks identical: the Dev Server may not enforce function
 *   concurrency at all. `canary.ts` distinguishes them — its step BLOCKS for
 *   fifteen seconds, so under a limit of 2 no more than two should run.
 *   **Six ran.**
 *
 * The structural reason it cannot be fixed locally: a plan-tier limit is
 * enforced by Inngest Cloud, and the Dev Server has no account, so it cannot
 * know a tier. This fires the same canary somewhere that does.
 *
 * §1.4 demoted the question — a run ENDS at a human gate rather than parking, so
 * nothing about chains turns on it. It still decides the **sandbox wait at
 * station 9**, where the park is a build of minutes rather than a person's
 * lunch. That is Phase 5, and this is its prerequisite.
 *
 * =============================================================================
 * THIS SCRIPT DOES NOT ANSWER THE QUESTION. IT ASKS IT
 * =============================================================================
 *
 * Sending events is all that can be automated from here. **The observation is
 * yours, in the Inngest dashboard**, and it is one number: how many runs are
 * `Running` at the same moment. Reading it out of an API would need a signing
 * key and an endpoint this script would be guessing at; watching a list for
 * fifteen seconds needs neither and cannot be misread by a wrong assumption
 * about someone else's API.
 *
 * =============================================================================
 * IT REFUSES TO RUN AGAINST THE DEV SERVER
 * =============================================================================
 *
 * That is the test already performed, and it came back inconclusive. Running it
 * again there would produce the same six-of-six and invite the same wrong
 * reading — which is exactly how a canary that proves nothing gets believed the
 * second time.
 *
 * Usage:
 *   INNGEST_EVENT_KEY=<the target environment's key> node scripts/inngest-canary.mjs
 *   … --count 6      how many to fire (default 6, three times the limit of 2)
 */
import { Inngest } from "inngest";

const argv = process.argv.slice(2);
const arg = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : null;
};

const count = Number(arg("count") ?? 6);
const eventKey = (process.env.INNGEST_EVENT_KEY ?? "").trim();
const dev = (process.env.INNGEST_DEV ?? "").trim();

const die = (msg) => { console.error(`\ninngest-canary: ${msg}\n`); process.exit(2); };

if (dev) {
  die(
    "INNGEST_DEV is set, so this would fire at the local Dev Server — which is where the\n" +
    "  question was already asked and came back UNANSWERABLE. Six probes ran under a limit\n" +
    "  of 2, and the Dev Server has no account, so it cannot enforce a plan tier.\n\n" +
    "  Unset INNGEST_DEV and supply the target environment's INNGEST_EVENT_KEY.",
  );
}
if (!eventKey) {
  die(
    "INNGEST_EVENT_KEY is required, and it must be the key for the environment the DEPLOYED\n" +
    "  app registered into — a branch environment, if the Vercel integration created one.\n" +
    "  Events sent to the wrong environment arrive somewhere with no functions in it, which\n" +
    "  is one of the four failure modes .env.example lists that all present as silence.",
  );
}
if (!Number.isInteger(count) || count < 3) {
  die("--count must be an integer of at least 3. Below the limit it proves nothing.");
}

const inngest = new Inngest({ id: "karant", eventKey });

console.log(`\nconcurrency canary — CHAINS.md Phase 1, question 4\n`);
console.log(`  firing ${count} × karant/canary.requested`);
console.log(`  the function declares concurrency: { limit: 2 } and BLOCKS for 15s per run\n`);

const sent = [];
for (let i = 0; i < count; i++) {
  /* Fired one at a time with the index in the payload, so the dashboard rows
     are individually identifiable rather than a batch nobody can tell apart. */
  const r = await inngest.send({
    name: "karant/canary.requested",
    data: { probe: i + 1, of: count, firedBy: "scripts/inngest-canary.mjs" },
  });
  sent.push(...(r.ids ?? []));
}

console.log(`  sent ${sent.length} event(s)`);
console.log(`  first id: ${sent[0] ?? "(none returned)"}\n`);

console.log("─".repeat(72));
console.log(" NOW WATCH THE DASHBOARD FOR THE NEXT ~60 SECONDS");
console.log("─".repeat(72));
console.log("  Open the Inngest environment the deployed app registered into, and count how");
console.log("  many runs of `phase1-concurrency-canary` are RUNNING at the same moment.\n");
console.log(`  AT MOST 2 AT A TIME  -> concurrency is enforced. The canary works, and the`);
console.log(`                          ORIGINAL probe's six-of-six therefore meant what it`);
console.log(`                          looked like: waiting at a waitForEvent does NOT hold a`);
console.log(`                          slot. Record it in CHAINS.md §10 with the date.`);
console.log(`  ALL ${String(count).padEnd(2)} AT ONCE     -> enforcement is absent HERE TOO, and this environment`);
console.log(`                          cannot answer the question either. Do not record a`);
console.log(`                          result; record that the venue was wrong.\n`);
console.log("  Either way the answer is about THIS environment's plan tier. A different tier");
console.log("  is a different answer, and §10 should say which one was measured.\n");
