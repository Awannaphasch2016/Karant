#!/usr/bin/env node
/*
  ledger — operator-side spend attribution ([[Resource algebra]] law 1:
  total spend equals the sum of spend-per-purpose; an unattributed token
  is the first defect).

  HONEST SCOPE, stated because the gap matters: a seat cannot read its own
  main-loop token counts from inside. What IS measurable and therefore
  recorded here: DELEGATED work — subagent runs report real token counts
  and carry a chosen engine — plus the purpose each was spent on. Main-loop
  spend is recorded as ATTRIBUTED-BUT-UNMETERED (tokens null), never as
  zero: absent and zero are different facts.

  Rows land on the shared record as kind=signal, ref=spend:<purpose>,
  so every report is a fold over the log rather than a second store.

  usage:
    node scripts/ledger.mjs add --purpose scouting --engine sonnet \
         --tokens 75306 --note "a2a ecosystem recon"
    node scripts/ledger.mjs add --purpose strategy --engine main --note "..."
    node scripts/ledger.mjs report [--after <seq>]
*/
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
const rec = (args) => execFileSync("node", [resolve(REPO, "scripts/record.mjs"), ...args],
  { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 90000, maxBuffer: 64 * 1024 * 1024 });

if (cmd === "add") {
  const purpose = flag("purpose"), engine = flag("engine");
  if (!purpose || !engine) { console.error("REFUSED: --purpose and --engine are required (an unattributed token is the defect this exists against)"); process.exit(2); }
  const tokensRaw = flag("tokens");
  const tokens = tokensRaw === null ? null : Number(tokensRaw);
  if (tokensRaw !== null && !Number.isFinite(tokens)) { console.error("REFUSED: --tokens must be a number, or omitted for unmetered"); process.exit(2); }
  const payload = JSON.stringify({
    "signal-type": "spend", purpose, engine,
    tokens,                                  // null = UNMETERED, never 0
    metered: tokens !== null,
    note: flag("note", ""),
  });
  const out = rec(["append", "--kind", "signal", "--channel", "system", "--actor", "racing",
    "--trust", "authenticated:codespace", "--recorded-body", "codespace",
    "--ref", `spend:${purpose}`, "--payload", payload]);
  console.log(out.trim().split("\n")[0]);
  process.exit(0);
}

if (cmd === "report") {
  const rows = JSON.parse(rec(["read", "--json"])).rows
    .filter((r) => String(r.ref ?? "").includes("spend:"));
  if (!rows.length) { console.log("SUMMARY ledger 0 rows — nothing attributed yet"); process.exit(0); }
  const byPurpose = {}, byEngine = {};
  let metered = 0, unmetered = 0;
  for (const r of rows) {
    const p = r.payload ?? {};
    const key = p.purpose ?? "unknown", eng = p.engine ?? "unknown";
    byPurpose[key] ??= { tokens: 0, unmetered: 0, n: 0 };
    byEngine[eng] ??= { tokens: 0, unmetered: 0, n: 0 };
    byPurpose[key].n++; byEngine[eng].n++;
    if (typeof p.tokens === "number") { byPurpose[key].tokens += p.tokens; byEngine[eng].tokens += p.tokens; metered++; }
    else { byPurpose[key].unmetered++; byEngine[eng].unmetered++; unmetered++; }
  }
  const line = (o) => Object.entries(o).sort((a, b) => b[1].tokens - a[1].tokens)
    .map(([k, v]) => `  ${k.padEnd(14)} ${String(v.tokens).padStart(9)} tok · ${v.n} run(s)${v.unmetered ? ` · ${v.unmetered} UNMETERED` : ""}`).join("\n");
  console.log("BY PURPOSE\n" + line(byPurpose));
  console.log("BY ENGINE\n" + line(byEngine));
  console.log(`SUMMARY ledger ${rows.length} rows · ${metered} metered · ${unmetered} unmetered (main-loop spend is not readable from inside — absent, not zero)`);
  process.exit(0);
}

console.error("usage: ledger.mjs add --purpose <p> --engine <e> [--tokens n] [--note s] | ledger.mjs report");
process.exit(2);
