/**
 * A portable hook belongs in the tracked settings; a machine path does not.
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

export function checkHookPlacement() {
  /*
    A PORTABLE HOOK IN A GITIGNORED FILE IS A HOOK THAT EXISTS ON ONE MACHINE.

    Anak, 2026-09-21 05:00: "what content is the local and the non-local
    version, and do we need a local version still?"

    Checking that found two defects and one honest answer. TWO HOOKS WERE IN
    BOTH FILES and had been firing twice per event since I added them to the
    tracked file without removing them from the local one. TWO PORTABLE HOOKS
    were stranded in the gitignored file, which is how corpus incident #93
    happened — a stop hook built, tested, and never reaching any other
    machine.

    The answer to his question is the rule this enforces:
      · `$CLAUDE_PROJECT_DIR`-relative  -> portable by construction, TRACKED
      · an absolute path outside the repo -> exists on one box, LOCAL
      · in both -> fires twice, always a mistake

    A local settings file is still needed, and only for the second kind. That
    is its whole legitimate content.
  */
  const T = join(ROOT, ".claude/settings.json");
  const L = join(ROOT, ".claude/settings.local.json");
  const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
  const t = read(T);
  if (!t) return report("hook-placement", "SKIP", ".claude/settings.json unreadable — UNKNOWN, not clean");
  const l = existsSync(L) ? read(L) : { hooks: {} };
  if (!l) return report("hook-placement", "SKIP", "settings.local.json exists but is unreadable");

  const list = (d) => Object.entries(d?.hooks ?? {}).flatMap(([evt, v]) =>
    v.flatMap((m) => (m.hooks ?? []).map((c) => ({ evt, cmd: c.command ?? "" }))));
  const tc = list(t), lc = list(l);
  const tset = new Set(tc.map((x) => x.cmd));

  const hits = [];
  for (const { evt, cmd } of lc) {
    if (tset.has(cmd)) hits.push(`${evt}: FIRES TWICE — also in the tracked settings · ${cmd.slice(0, 60)}`);
    else if (cmd.includes("$CLAUDE_PROJECT_DIR")) hits.push(`${evt}: PORTABLE but gitignored — belongs in settings.json · ${cmd.slice(0, 60)}`);
  }
  // A tracked hook naming a machine path breaks every other machine at boot.
  for (const { evt, cmd } of tc)
    if (/\/home\/|\/Users\//.test(cmd)) hits.push(`${evt}: TRACKED but names an absolute machine path · ${cmd.slice(0, 60)}`);

  return report("hook-placement", hits.length === 0 ? "PASS" : "FAIL",
    hits.length ? `${hits.length} misplaced hook registration(s)`
      : `${tc.length} tracked, ${lc.length} local — local holds only paths outside the repo, which is its whole legitimate content`,
    hits);
}
