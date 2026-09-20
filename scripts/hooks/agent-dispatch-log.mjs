#!/usr/bin/env node
/*
  agent-dispatch-log — fires on PreToolUse for Agent.

  Anak, 2026-09-21 04:52: "what LLM model do you use to run those agents?
  Also, which agent is run, for what? It should be locked as well for later
  analysis."

  Seven agents were launched on 2026-09-21 and NONE of it was on the record.
  Which agent, on what model, for what task, how long, what it returned —
  all of it existed only in one session's transcript on one box. The entire
  night's argument was that a thing kept only in a transcript is a thing that
  does not survive, and the agent fleet was the least-recorded part of it.

  So every dispatch writes a row BEFORE the agent starts: type, model, and
  the task's first line. Later analysis — which agent type actually helps,
  what a model costs per task class, whether isolated agents collide less —
  needs this to exist, and it cannot be reconstructed afterwards.

  IT ALSO ENFORCES THE ISOLATION RULING (seq 811) the only honest way a
  non-blocking hook can: a WRITE-CAPABLE agent launched without
  isolation:"worktree" is reported to Anak, naming the type. It does not
  block — a checkpoint that can break the work gets removed, and then it
  checks nothing.
*/
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

let input = ""; try { input = readFileSync(0, "utf8"); } catch {}
let p = {}; try { p = JSON.parse(input); } catch {}
const inp = p?.tool_input ?? {};
const type = inp.subagent_type ?? "general-purpose";
const model = inp.model ?? "inherit";
const iso = inp.isolation ?? "none";
const desc = inp.description ?? "";
const first = String(inp.prompt ?? "").split("\n").find((l) => l.trim()) ?? "";

// Agents that cannot write need no worktree; paying for one is waste.
const READ_ONLY = new Set(["verifier", "miner", "recon", "Explore", "Plan", "claude-code-guide"]);
const risky = !READ_ONLY.has(type) && iso === "none";

try {
  execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
    "--actor", `agent@${type}`, "--trust", "system", "--ref", `agent:dispatch:${type}`,
    "--body", `DISPATCH ${type} · model=${model} · isolation=${iso} · "${desc}" · ${first.slice(0, 140)}`],
    { encoding: "utf8", timeout: 25000 });
} catch { /* never block a dispatch on a logging failure */ }

if (risky) {
  /*
    STRUCTURAL, NOT ADVISORY. Anak, 2026-09-21 04:50: "is it ad hoc, act from
    memory, or mechanized already?" It was half — the hook DETECTED a
    write-capable agent launched without isolation and then let it through,
    which leaves compliance resting on the agent remembering a parameter.
    That is the habitual grade the whole night has been about.

    So it DENIES. A PreToolUse hook can refuse the call, and refusing is the
    only grade at which "I forgot" stops being possible. The refusal names
    the exact fix, because a gate that blocks without saying how to pass is a
    gate people route around — and a routed-around gate checks nothing.

    THE ESCAPE IS DELIBERATE AND NARROW: a prompt containing
    `ISOLATION-NOT-NEEDED:` followed by a reason passes. Not a flag — a
    sentence, because stating why is the part that makes an exemption a
    decision rather than a habit. The reason lands on the record with the
    dispatch.
  */
  const excuse = String(inp.prompt ?? "").match(/ISOLATION-NOT-NEEDED:\s*([^\n]{8,})/);
  if (!excuse) {
    console.log(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          `${type} can write files and was launched without isolation, into a checkout shared with the main thread and every other agent. ` +
          `Ruling seq 811 (container-use per set of agents on the same task). ` +
          `Add isolation: "worktree" to this Agent call. ` +
          `If isolation genuinely is not needed, put a line in the prompt reading ISOLATION-NOT-NEEDED: <why>, which is recorded with the dispatch.`,
      },
    }));
    process.exit(0);
  }
  try {
    execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
      "--actor", `agent@${type}`, "--trust", "system", "--ref", `agent:isolation-waived:${type}`,
      "--body", `ISOLATION WAIVED for ${type} · reason: ${excuse[1].trim().slice(0, 200)}`],
      { encoding: "utf8", timeout: 25000 });
  } catch {}
  const TOKEN = process.env.TELEGRAM_BOT_TOKEN, CHAT = process.env.KARANT_OPS_CHAT ?? "-1004395486854";
  if (TOKEN) {
    const text = [`⚠️ ${type} dispatched WITHOUT isolation`, "",
      `"${desc}"`, "",
      `It can write, and it shares this checkout with the main thread and any other agent.`,
      `Ruling seq 811: container-use per set of agents on the same task.`,
      `The fix is one parameter — isolation:"worktree" — not a thing to build.`,
      "", "This reached you from a hook, not from the agent it is about."].join("\n");
    try {
      await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, { method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: CHAT, text, disable_notification: true }) });
    } catch {}
  }
}
process.exit(0);
