#!/usr/bin/env node
// dispatcher — the standing loop, v1 = MONITOR ONLY (safe for unattended run).
//
// The Reconciliation-loop skeleton (cn-09 + MAPE-K): observe the world, beat
// it to the record, so a body's aliveness and the lane depth are VISIBLE and
// the pit wall has a real pulse. It does NOT execute agent-lane work yet —
// Execute needs the oracle line (mechanical auto-binds; judgment -> CSW) and
// Anak's waking design. A monitor that quietly grew into an executor is the
// failure this comment exists against.
//
// Runs anywhere record.mjs runs (psql on the codespace now; REST on the body
// once OPS_REST_KEY lands). One beat per interval; exits loud on repeated
// record failure rather than spinning silently.
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BODY = process.env.DISPATCHER_BODY ?? "codespace";
const EVERY = Number(process.env.DISPATCHER_INTERVAL_MS ?? 300000); // 5m default
const sh = (a) => { try { return execFileSync("node", a, { cwd: REPO, encoding: "utf8", stdio: ["ignore","pipe","pipe"], timeout: 90000 }); } catch (e) { return null; } };

const beat = () => {
  let lanes = "unknown", pulse = "?";
  try { const d = JSON.parse(sh(["scripts/toc.mjs","--for","all","--json"]) ?? "null");
        if (d) lanes = `${d.items.filter(i=>i.lane==="agent").length}A/${d.items.filter(i=>i.lane==="human").length}H`; } catch {}
  const out = sh(["scripts/record.mjs","append","--kind","beat","--channel","cloud-routine",
    "--actor", `dispatcher@${BODY}`, "--trust","system","--recorded-body", BODY,
    "--ref", `dispatcher:${BODY}`, "--payload", JSON.stringify({ lanes, at_ms: null })]);
  if (out) { console.log(`${new Date().toISOString()} beat ${BODY} · lanes ${lanes} · ${out.trim().split("\n")[0]}`); return true; }
  console.error(`${new Date().toISOString()} beat FAILED — record unreachable`);
  return false;
};

console.log(`dispatcher v1 (monitor) up on ${BODY}, every ${EVERY/1000}s`);
let fails = 0;
beat();
setInterval(() => { if (!beat()) { if (++fails >= 3) { console.error("3 consecutive record failures — exiting loud"); process.exit(1); } } else fails = 0; }, EVERY);
