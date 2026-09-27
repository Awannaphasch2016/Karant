#!/usr/bin/env node
/*
  agent-finish-log — fires on SubagentStop.

  A dispatch row without a matching finish row makes every agent look
  permanently running; a finish row without a dispatch makes it invisible.
  The pair is what lets the fleet surface answer "what is running NOW", which
  is the question that surface exists for and could not answer at 04:35 while
  three agents worked.
*/
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
let input = ""; try { input = readFileSync(0, "utf8"); } catch {}
let p = {}; try { p = JSON.parse(input); } catch {}
const type = p?.subagent_type ?? p?.tool_input?.subagent_type ?? "unknown";
try {
  execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
    "--actor", `agent@${type}`, "--trust", "system", "--ref", `agent:finish:${type}`,
    "--body", `FINISHED ${type}`], { encoding: "utf8", timeout: 25000 });
} catch {}
process.exit(0);
