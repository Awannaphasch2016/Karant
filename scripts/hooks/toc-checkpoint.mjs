#!/usr/bin/env node
// toc-checkpoint — a Stop hook that makes an empty agent lane un-claimable from
// memory. It injects the DERIVED agent-lane count at every Stop, so "nothing to
// do" must be a fact about `toc --for agent`, never a recollection.
//
// It does NOT hard-block. The agent lane is structurally never empty (hundreds
// of items), so `decision:"block"` would deadlock — and lane.mjs already settled
// the philosophy: print the population, do not decide it. The stopping rule is
// "an agent stopping while this is non-empty owes a REASON" — this supplies the
// number that reason must answer to.
//
// Same discipline as gap-checkpoint: never throws past the wrapper, one exit (0),
// silent on any internal failure — a broken checkpoint must not break Stop.
import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

try {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  let out;
  try {
    out = execFileSync("node", [resolve(repo, "scripts/toc.mjs"), "--for", "agent", "--json"],
      { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 25000 });
  } catch { process.exit(0); } // toc unavailable -> silent, never break Stop
  const { items = [], sources = [] } = JSON.parse(out);
  if (items.length === 0) process.exit(0); // genuinely empty (per the sources) -> no nudge
  // ONE LINE. These render into the sponsor's phone view (caught 2026-09-15);
  // the agent knows what the numbers mean — length here is his cost, not mine.
  const unknown = sources.filter(s => /UNKNOWN|UNREACHABLE/.test(s)).length;
  const msg = `[toc] agent lane: ${items.length} open${unknown ? ` (+${unknown} src UNKNOWN)` : ""} · top ${items[0]?.id} — a stop owes a reason`;
  process.stdout.write(JSON.stringify({ systemMessage: msg }) + "\n");
} catch { /* fall through */ }
process.exit(0);
