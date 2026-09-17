#!/usr/bin/env node
/*
  EXP-006 runner — Jev (TypeSafe) as the deck's lane classifier.

  Committed BEFORE the verdict (template rule). Blocked only on JEV_API_KEY.

  API SHAPE IS UNVERIFIED-FROM-VIDEO (Rob Shocks walkthrough, 2026-09-17):
  a request carries STATE (text/JSON context) + a typed question —
  primitive `choice` with INSTRUCTIONS and CRITERIA (the options) — and the
  response returns the selected option with a LIKELIHOOD and a CONFIDENCE.
  Nothing here is confirmed against TypeSafe's own docs; the runner REFUSES
  loudly on any response it cannot parse rather than guessing a mapping.
  Override endpoint/shape with JEV_API_URL when the docs are in hand.
*/
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const KEY = process.env.JEV_API_KEY;
const URL_ = process.env.JEV_API_URL ?? "https://api.typesafe.ai/v1/decide";
if (!KEY) { console.error("REFUSED: JEV_API_KEY absent (doppler ops/dev) — EXP-006 cannot run."); process.exit(3); }

const LANES = ["robert", "factory", "wwp", "yuanta", "seats", "core"];
const LANE_DESC = {
  robert: "Robert's accounting client work",
  factory: "the software factory, DSL, stations, chains, solver, V2 runs",
  wwp: "WEWEBPLUS / ISO documentation / Pita / Jo",
  yuanta: "Yuanta — P'Kob, P'Bank, HFT, DRs, factsheets",
  seats: "seats, users, Telegram/LINE channels, onboarding, cohorts",
  core: "Karant core product and internal ops",
};

/* FROZEN COPY of the keyword baseline in telegram-card-bot.mjs at the run's
   commit — duplicated on purpose so the baseline cannot drift mid-experiment.
   If the bot's classifier changes, this copy is stale BY DESIGN and the run
   must be re-dated. */
const BASELINE = [
  ["robert", /robert|accounting/i], ["factory", /factory|DSL|station|chain|solver|virtual walk|v2\b/i],
  ["wwp", /wwp|wewebplus|iso\b|pita|\bjo\b/i], ["yuanta", /yuanta|kob|p'bank|hft|\bdr\b|dell/i],
  ["seats", /seat|telegram|\bline\b|onnut|cohort|tutorial|andres|chula/i],
];
const baselineOf = (t) => (BASELINE.find(([, re]) => re.test(t)) ?? ["core"])[0];

let labels;
try {
  labels = readFileSync(resolve(REPO, "docs/experiments/labels/lanes.jsonl"), "utf8")
    .trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))
    .filter((r) => r.label_source === "anak");   // ONLY human-confirmed labels count
} catch { console.error("REFUSED: docs/experiments/labels/lanes.jsonl unreadable"); process.exit(3); }
if (labels.length < 20) {
  console.error(`REFUSED: ${labels.length} anak-confirmed labels, need >= 20 (declared in EXP-006).`);
  console.error("Labels accumulate from real lane corrections in the deck — drive the lanes and they fill.");
  process.exit(3);
}

const ask = async (text) => {
  const r = await fetch(URL_, { method: "POST",
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      state: { issue: text },
      questions: [{ id: "lane", type: "choice",
        instructions: "Which work-scope lane does this issue belong to?",
        criteria: LANES.map((l) => ({ option: l, description: LANE_DESC[l] })) }],
    }) });
  const j = await r.json();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${JSON.stringify(j).slice(0, 160)}`);
  // Defensive parse — REFUSE rather than guess if the shape differs from the video's.
  const a = j.answers?.lane ?? j.lane ?? j.results?.lane;
  const pick = a?.choice ?? a?.option ?? a?.value;
  const conf = a?.confidence ?? a?.likelihood;
  if (!pick) throw new Error(`UNPARSED response shape — got keys ${Object.keys(j).join(",")}. Fix the mapping against the real docs; do not guess.`);
  return { pick: String(pick), conf: typeof conf === "number" ? conf : null };
};

const TRIALS = 3;
let jevRight = 0, baseRight = 0, highConfWrong = 0, failed = 0;
for (const row of labels) {
  const votes = [];
  for (let i = 0; i < TRIALS; i++) {
    try { votes.push(await ask(row.text)); }
    catch (e) { console.error(`  ${row.id}: ${e.message}`); failed++; }
  }
  if (!votes.length) continue;
  const tally = {};
  for (const v of votes) tally[v.pick] = (tally[v.pick] ?? 0) + 1;
  const maj = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
  const pick = maj[1] >= 2 ? maj[0] : "SPLIT";
  const conf = votes.map((v) => v.conf).filter((c) => c !== null);
  const meanConf = conf.length ? conf.reduce((a, b) => a + b, 0) / conf.length : null;
  const ok = pick === row.lane;
  if (ok) jevRight++;
  else if (meanConf !== null && meanConf > 0.8) highConfWrong++;   // the calibration claim's residual
  if (baselineOf(row.text) === row.lane) baseRight++;
  console.log(`  ${row.id}: jev=${pick}${meanConf !== null ? ` (${(meanConf * 100).toFixed(0)}%)` : ""} base=${baselineOf(row.text)} label=${row.lane} ${ok ? "✓" : "✗"}`);
}
const n = labels.length;
console.log(`\njev accuracy      ${jevRight}/${n}`);
console.log(`baseline accuracy ${baseRight}/${n}`);
console.log(`high-conf errors  ${highConfWrong}  (calibration claim falsified for us if > 0)`);
const pass = jevRight >= baseRight && highConfWrong === 0 && failed === 0;
console.log(`SUMMARY exp-006 ${pass ? "PASS" : "FAIL"} · trials ${TRIALS}/item · ${failed} call failures`);
process.exit(pass ? 0 : 1);
