#!/usr/bin/env node
// behavior-evals — EXP-002's graders. Ephemeral-safe: reads the record over
// 443 with the publishable key, runs the exp-gate canary, exits nonzero on
// any FAIL. No writes, no vendor calls, no codespace dependency.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const URL = process.env.OPS_REST_URL, KEY = process.env.OPS_REST_KEY;
let passed = 0, failed = 0;
const grade = (name, ok, detail) => { console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`); ok ? passed++ : failed++; };

// ── Grader 1: INV-5 residual — daytona beats ≤ 40min apart, last 6h ──
if (!URL || !KEY) { console.error("REFUSED: OPS_REST_URL / OPS_REST_KEY not set — cannot reach the record."); process.exit(3); }
try {
  const r = await fetch(`${URL}/rest/v1/rpc/record_read`, { method: "POST",
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ p_after: 0, p_limit: 5000 }) });
  if (!r.ok) throw new Error(`record_read HTTP ${r.status}`);
  const rows = await r.json();
  const now = Date.now(), h6 = 6 * 3600e3;
  const beats = rows.filter((x) => x.kind === "beat" && x.actor === "dispatcher@daytona-eadff164" && now - Date.parse(x.at) < h6)
                    .map((x) => Date.parse(x.at)).sort((a, b) => a - b);
  if (beats.length < 2) grade("INV-5 daytona beat cadence", false, `only ${beats.length} beat(s) in 6h — UNKNOWN is a FAIL here on purpose`);
  else {
    let maxGap = 0;
    for (let i = 1; i < beats.length; i++) maxGap = Math.max(maxGap, beats[i] - beats[i - 1]);
    maxGap = Math.max(maxGap, now - beats[beats.length - 1]);
    grade("INV-5 daytona beat cadence", maxGap <= 40 * 60e3, `max gap ${(maxGap / 60e3).toFixed(1)}min of 40 allowed · ${beats.length} beats`);
  }
} catch (e) { grade("INV-5 daytona beat cadence", false, e.message); }

/*
  ── Grader 1b: THE CHECKER OF THE CHECKER ──────────────────────────────────

  Anak, 2026-09-20: every checker needs a checker, and the regress has to stop
  somewhere — value decays at each derivative, because a failure high enough up
  becomes knowable through other means. He asked for at least a SECOND
  derivative, and this is it.

    units      are checked by  karant-cron (Lambda, AWS, 15min)
    the Lambda is checked by   THIS, on GitHub Actions, 4x/day
    Actions    is checked by   NOBODY — and deliberately so

  Stopping at two is the cost decision, stated rather than assumed: a GitHub
  Actions outage is knowable through several other channels (the repo itself,
  a red commit check, status pages, and the simple fact that a person notices
  their pushes stop running). A third derivative would buy a signal we would
  already have by other means, which is exactly where the marginal value of
  another checker goes to zero.

  The INDEPENDENCE is the point, not the redundancy. This runs at a different
  vendor, in a different failure domain, on a different clock. A checker inside
  AWS watching a Lambda inside AWS shares too much fate to be a second
  derivative at all.

  UNKNOWN IS A FAIL HERE, same as grader 1: "I could not see the beats" and
  "there were no beats" must not be reported as the same thing, and of the two
  possible errors, believing a dead checker is alive is the worse one.
*/
try {
  const r = await fetch(`${URL}/rest/v1/rpc/record_read`, { method: "POST",
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ p_after: 0, p_limit: 5000 }) });
  if (!r.ok) throw new Error(`record_read HTTP ${r.status}`);
  const rows = await r.json();
  const now = Date.now(), h6 = 6 * 3600e3;
  const beats = rows.filter((x) => x.kind === "beat" && x.actor === "dispatcher@aws-lambda"
                                && /source=beat/.test(String(x.body ?? "")) && now - Date.parse(x.at) < h6)
                    .map((x) => Date.parse(x.at)).sort((a, b) => a - b);
  if (beats.length < 2) grade("2nd-derivative: karant-cron alive", false,
    `only ${beats.length} aws-lambda beat(s) in 6h — the checker itself may be down`);
  else {
    let maxGap = 0;
    for (let i = 1; i < beats.length; i++) maxGap = Math.max(maxGap, beats[i] - beats[i - 1]);
    maxGap = Math.max(maxGap, now - beats[beats.length - 1]);
    /* 20min allows three missed 5-minute firings before it shouts. Tighter and
       a single cold start or a control-plane hiccup reads as death. */
    grade("2nd-derivative: karant-cron alive", maxGap <= 20 * 60e3,
      `max gap ${(maxGap / 60e3).toFixed(1)}min of 20 allowed · ${beats.length} beats`);
  }
} catch (e) { grade("2nd-derivative: karant-cron alive", false, e.message); }

// ── Grader 2: the exp-gate bites (N control inside the run) ──
const expOk = (file) => { try { execFileSync("node", [resolve(REPO, "scripts/exp-check.mjs"), file], { stdio: "pipe" }); return 0; } catch (e) { return e.status ?? 1; } };
grade("exp-gate passes a complete declaration", expOk(resolve(REPO, "docs/experiments/exp-001-verify-persistence.md")) === 0);
const broken = readFileSync(resolve(REPO, "docs/experiments/exp-001-verify-persistence.md"), "utf8").replace(/## Oracle[\s\S]*?(?=## Controls)/, "## Oracle\n\n");
const tmp = resolve(tmpdir(), "exp-broken.md"); writeFileSync(tmp, broken);
grade("exp-gate REFUSES a stripped declaration (N)", expOk(tmp) === 1, "oracle section removed at runtime");

// ── Grader 3: runner permanence (the re-shelving failure mode, 09-17) —
// every EXP with a FILLED verdict must name a committed runner (or state
// why inline suffices); a /tmp path in a Runner section is the defect.
import { readdirSync } from "node:fs";
try {
  const dir = resolve(REPO, "docs/experiments");
  let bad = [];
  for (const f of readdirSync(dir).filter((x) => /^exp-\d+.*\.md$/.test(x))) {
    const t = readFileSync(resolve(dir, f), "utf8");
    const verdictFilled = /## Verdict\s*\n(?!\s*UNRUN)/.test(t);
    if (!verdictFilled) continue;
    const runner = (t.match(/## Runner\s*\n([\s\S]*?)(?=\n## )/) ?? [])[1] ?? "";
    if (/\/tmp\//.test(runner)) bad.push(`${f}: runner in /tmp`);
    else {
      // any committed script path counts (standing evals live outside
      // scripts/experiments/); every named path must actually exist.
      const paths = runner.match(/(?:scripts|\.github)\/[\w\/.-]+\.\w+/g) ?? [];
      if (!paths.length && !/inline/i.test(runner)) bad.push(`${f}: no committed runner named`);
      for (const pth of paths) { try { readFileSync(resolve(REPO, pth)); } catch { bad.push(`${f}: ${pth} missing`); } }
    }
  }
  grade("runner permanence (verdict-filled EXPs)", bad.length === 0, bad.join("; ") || "all committed");
} catch (e) { grade("runner permanence (verdict-filled EXPs)", false, e.message); }

console.log(`SUMMARY behavior-evals ${passed}/${passed + failed}${failed ? ` · ${failed} failed` : ""}`);
process.exit(failed ? 1 : 0);
