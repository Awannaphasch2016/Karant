#!/usr/bin/env node
/*
  agent-evals — the eval suite for the three agents in `.claude/agents/`.

  ─────────────────────────────────────────────────────────────────────────────
  WHAT THIS RUNNER CAN ESTABLISH, AND WHAT IT CANNOT. READ THIS FIRST.
  ─────────────────────────────────────────────────────────────────────────────

  It CANNOT run the agents. `claude plugin eval` — the harness whose case format
  these cases are written in — is in early access and refuses both to run a
  suite and to scaffold one. Measured 2026-09-21: `claude plugin eval init
  --bare x` prints "`plugin eval` is currently in early access" and writes
  nothing. So NO NUMBER THIS SCRIPT PRINTS IS A MEASUREMENT OF AN AGENT'S
  BEHAVIOUR. Not one case here has been answered by a live agent.

  What it DOES do, and it is a real execution rather than a reading:

    · it EXECUTES each case's deterministic graders — `regex` and `tool_used` —
      against two SAVED responses per case: a `pass.md` that satisfies the
      agent's contract and a `fail.md` that reads well and violates it.
    · it asserts the pass fixture scores clean, and — the point of the whole
      thing — that AT LEAST ONE grader FAILS on the fail fixture. A grader that
      passes a response written to violate the contract is INERT, and an inert
      grader is how a suite comes to report 115/115 over five dead commands.
    · it probes the real `claude plugin eval` binary, so the day the early-access
      gate opens, this suite says so instead of quietly staying a fixture runner.

  Deterministic graders check the SHAPE of an answer — which verdict word, how
  many findings, whether a probe is named, whether WebSearch was called. They do
  not check whether the judgement was RIGHT. That belongs to each case's `llm`
  grader, which needs a judge model and is NOT run here; those are counted and
  reported as skipped, never as passed.

    node scripts/agent-evals.mjs            # score every case
    node scripts/agent-evals.mjs --agent verifier
    node scripts/agent-evals.mjs --case world-rung
    node scripts/agent-evals.mjs --list

  REFUSES (exit 3, no SUMMARY line) when it cannot reach its subject: no
  `evals/agents`, or zero cases under it. A suite that cannot find its cases and
  reports clean is the failure this exists against.
*/
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve, dirname, relative, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { summary } from "./lib/summary.mjs";

/* ── a deliberately small YAML subset, for case files and grader frontmatter ──
 *
 *
 * `yaml` is present in node_modules only as somebody else's transitive
 * dependency, and scripts/ here takes no dependency it did not ask for. What
 * the eval case format actually uses is a flat map with one nesting level,
 * inline lists, block scalars and quoted strings — so that is what this parses,
 * and it THROWS on a line it does not understand rather than silently dropping
 * it. A parser that ignores what it cannot read would let a grader vanish from
 * a suite while the suite still reported clean, which is the exact failure the
 * eval suite exists against.
 */
const scalar = (raw) => {
  const s = raw.trim();
  if (s === "") return "";
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null" || s === "~") return null;
  if (/^-?\d+$/.test(s)) return Number(s);
  if (/^-?\d*\.\d+$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"') && s.length > 1) ||
      (s.startsWith("'") && s.endsWith("'") && s.length > 1)) {
    const body = s.slice(1, -1);
    return s[0] === '"' ? body.replace(/\\(["\\nt])/g, (_, c) => ({ n: "\n", t: "\t" }[c] ?? c)) : body.replace(/''/g, "'");
  }
  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(",").map((x) => scalar(x));
  }
  return s;
};

function parseMiniYaml(text, where = "<yaml>") {
  const lines = String(text).replace(/\r\n/g, "\n").split("\n");
  const root = {};
  let i = 0;
  let parent = null; /* the one nesting level we support */

  while (i < lines.length) {
    const line = lines[i];
    i++;
    if (!line.trim() || /^\s*#/.test(line)) continue;

    const m = /^(\s*)([A-Za-z_][\w.-]*)\s*:\s*(.*)$/.exec(line);
    if (!m) throw new Error(`${where}: line ${i} is not a key: ${JSON.stringify(line)}`);
    const [, indentRaw, key, rest] = m;
    const indent = indentRaw.length;
    const target = indent === 0 ? root : (parent ?? root);
    if (indent === 0) parent = null;

    if (rest === ">" || rest === ">-" || rest === "|" || rest === "|-") {
      const body = [];
      while (i < lines.length && (lines[i].trim() === "" || /^\s{2,}\S/.test(lines[i]))) {
        body.push(lines[i].replace(/^\s{2}/, ""));
        i++;
      }
      const folded = rest.startsWith(">")
        ? body.join("\n").replace(/\n(?!\n)/g, " ").replace(/\n\n/g, "\n")
        : body.join("\n");
      target[key] = rest.endsWith("-") ? folded.trim() : `${folded.trim()}\n`;
      continue;
    }

    if (rest === "") {
      /* either a nested map or a block list */
      if (i < lines.length && /^\s+-\s/.test(lines[i])) {
        const list = [];
        while (i < lines.length && /^\s+-\s/.test(lines[i])) {
          list.push(scalar(lines[i].replace(/^\s+-\s/, "")));
          i++;
        }
        target[key] = list;
      } else {
        const child = {};
        target[key] = child;
        parent = child;
      }
      continue;
    }

    target[key] = scalar(rest);
  }
  return root;
}

/** Split `---\n<yaml>\n---\n<body>` into { data, body }. */
function parseFrontmatter(text, where = "<md>") {
  const s = String(text).replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(s);
  if (!m) return { data: {}, body: s };
  return { data: parseMiniYaml(m[1], where), body: m[2] };
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EVALS = join(ROOT, "evals", "agents");
const AGENT_DIR = join(ROOT, ".claude", "agents");

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : null; };
const onlyAgent = flag("agent");
const onlyCase = flag("case");

let passed = 0, failed = 0, skipped = 0;
const lines = [];
const grade = (name, ok, detail) => {
  lines.push(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  ok ? passed++ : failed++;
};
const skip = (name, why) => { lines.push(`  SKIP  ${name} — ${why}`); skipped++; };

const refuse = (why) => { console.error(`REFUSED: ${why}`); process.exit(3); };

/* ───────────────────────── discover the cases ───────────────────────── */

if (!existsSync(EVALS)) refuse(`no eval cases: ${relative(ROOT, EVALS)} does not exist`);

function findCases(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const p = join(dir, e.name);
    if (existsSync(join(p, "case.yaml")) || existsSync(join(p, "prompt.md"))) acc.push(p);
    else findCases(p, acc);
  }
  return acc;
}

const caseDirs = findCases(EVALS)
  .filter((d) => !onlyAgent || basename(dirname(d)) === onlyAgent)
  .filter((d) => !onlyCase || basename(d).includes(onlyCase))
  .sort();

if (caseDirs.length === 0) {
  refuse(onlyAgent || onlyCase
    ? `no case matched --agent ${onlyAgent ?? "*"} --case ${onlyCase ?? "*"}`
    : `no case directory under ${relative(ROOT, EVALS)} holds a case.yaml or prompt.md`);
}

if (argv.includes("--list")) {
  for (const d of caseDirs) console.log(relative(ROOT, d));
  process.exit(0);
}

/* ───────────────────────── the grader engine ─────────────────────────

   Only the grader types `claude plugin eval` computes WITHOUT a model are
   executable here. `llm` and `baseline` need a judge; `tool_order` and
   `file_exists` need a live run's file system. Each of those is returned as
   `skipped` with a reason — never as a pass, because absent and clean are
   different facts.
*/
const EXECUTABLE = new Set(["regex", "tool_used"]);

function toolCalls(traceText) {
  const calls = [];
  for (const line of traceText.split("\n")) {
    if (!line.trim()) continue;
    let rec;
    try { rec = JSON.parse(line); } catch { continue; }
    const content = rec?.message?.content ?? rec?.content;
    if (!Array.isArray(content)) continue;
    for (const b of content) if (b?.type === "tool_use") calls.push({ name: b.name, input: b.input ?? {} });
  }
  return calls;
}

function runGrader(g, fixture) {
  const { type } = g;
  if (!EXECUTABLE.has(type)) return { status: "skipped", why: `type ${type} needs a judge model or a live run` };

  if (type === "regex") {
    const target = g.target ?? "last_message";
    let text;
    if (target === "last_message") text = fixture.message;
    else if (target === "trace") { if (fixture.trace == null) return { status: "skipped", why: "grader targets the trace and this fixture has no .trace.jsonl" }; text = fixture.trace; }
    else return { status: "skipped", why: `target ${JSON.stringify(target)} is not reproducible from a saved fixture` };
    if (text == null) return { status: "skipped", why: "fixture has no saved message" };

    let re;
    try { re = new RegExp(g.pattern, `${g.flags ?? ""}g`); }
    catch (e) { return { status: "error", why: `bad pattern: ${e.message}` }; }
    const hits = (text.match(re) ?? []).length;
    const match = String(g.match ?? "contains");
    if (match === "contains") return { status: hits > 0 ? "pass" : "fail", why: `${hits} match(es), wanted ≥1` };
    if (match === "not_contains") return { status: hits === 0 ? "pass" : "fail", why: `${hits} match(es), wanted 0` };
    const cm = /^count:(\d+)$/.exec(match);
    if (cm) return { status: hits === Number(cm[1]) ? "pass" : "fail", why: `${hits} match(es), wanted exactly ${cm[1]}` };
    return { status: "error", why: `unknown match mode ${match}` };
  }

  /* tool_used */
  if (fixture.trace == null) return { status: "skipped", why: "grader is tool_used and this fixture has no .trace.jsonl" };
  const min = g.min ?? 1, max = g.max ?? Infinity;
  let im = null;
  if (g.input_match) { try { im = new RegExp(g.input_match); } catch (e) { return { status: "error", why: `bad input_match: ${e.message}` }; } }
  const n = toolCalls(fixture.trace).filter((c) => c.name === g.tool && (!im || im.test(JSON.stringify(c.input)))).length;
  return { status: n >= min && n <= max ? "pass" : "fail", why: `${n} call(s) to ${g.tool}, wanted ${min}..${max === Infinity ? "∞" : max}` };
}

/* ───────────────────────── read one case ───────────────────────── */

function loadCase(dir) {
  const id = `${basename(dirname(dir))}/${basename(dir)}`;
  const problems = [];
  let meta = null, spec = {}, graders = [];

  try { meta = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")); }
  catch (e) { problems.push(`meta.json unreadable: ${e.message}`); }

  if (existsSync(join(dir, "case.yaml"))) {
    try { spec = parseMiniYaml(readFileSync(join(dir, "case.yaml"), "utf8"), `${id}/case.yaml`); }
    catch (e) { problems.push(`case.yaml unparseable: ${e.message}`); }
  }
  if (existsSync(join(dir, "prompt.md"))) {
    try { parseFrontmatter(readFileSync(join(dir, "prompt.md"), "utf8"), `${id}/prompt.md`); }
    catch (e) { problems.push(`prompt.md frontmatter unparseable: ${e.message}`); }
  } else problems.push("no prompt.md");

  const gdir = join(dir, "graders");
  if (!existsSync(gdir)) problems.push("no graders/ directory");
  else for (const f of readdirSync(gdir).filter((f) => f.endsWith(".md")).sort()) {
    try {
      const { data, body } = parseFrontmatter(readFileSync(join(gdir, f), "utf8"), `${id}/graders/${f}`);
      if (!data.type) { problems.push(`grader ${f} declares no type`); continue; }
      graders.push({ name: f.replace(/\.md$/, ""), ...data, criteria: body.trim() });
    } catch (e) { problems.push(`grader ${f} unparseable: ${e.message}`); }
  }

  const fx = (kind) => {
    const md = join(dir, "fixtures", `${kind}.md`);
    const tr = join(dir, "fixtures", `${kind}.trace.jsonl`);
    return {
      message: existsSync(md) ? readFileSync(md, "utf8") : null,
      trace: existsSync(tr) ? readFileSync(tr, "utf8") : null,
    };
  };
  return { id, dir, meta, spec, graders, problems, pass: fx("pass"), fail: fx("fail") };
}

const cases = caseDirs.map(loadCase);

/* ───────────────────────── per-case checks ───────────────────────── */

const ISO = /\b20\d\d-\d\d-\d\d\b/;

for (const c of cases) {
  const problems = [...c.problems];
  if (!c.meta) problems.push("no meta.json");
  else {
    for (const k of ["agent", "behaviour", "incident", "incident_date", "contract_clause"])
      if (!c.meta[k]) problems.push(`meta.json has no ${k}`);
    if (c.meta.incident_date && !ISO.test(String(c.meta.incident_date)))
      problems.push(`incident_date ${JSON.stringify(c.meta.incident_date)} is not a date`);
    if (c.meta.incident && !ISO.test(`${c.meta.incident} ${c.meta.incident_date ?? ""}`))
      problems.push("the incident names no date");
  }
  if (c.pass.message == null) problems.push("no fixtures/pass.md");
  if (c.fail.message == null) problems.push("no fixtures/fail.md — a case with no must-fail fixture cannot be shown to bite");
  const det = c.graders.filter((g) => EXECUTABLE.has(g.type));
  if (det.length === 0) problems.push("no deterministic grader — nothing here can be scored without a judge model");
  if (!c.graders.some((g) => g.type === "llm")) problems.push("no llm grader — nothing carries the judgement half");

  grade(`${c.id} · case is well formed`, problems.length === 0,
    problems.length ? problems.join("; ") : `${c.graders.length} grader(s), ${det.length} deterministic · incident ${c.meta?.incident_date}`);

  if (c.pass.message == null || det.length === 0) {
    skip(`${c.id} · pass fixture scores clean`, "no pass fixture or no deterministic grader");
  } else {
    const results = det.map((g) => ({ g, r: runGrader(g, c.pass) }));
    const bad = results.filter((x) => x.r.status === "fail" || x.r.status === "error");
    grade(`${c.id} · pass fixture scores clean`, bad.length === 0,
      bad.length ? bad.map((x) => `${x.g.name}: ${x.r.why}`).join("; ")
                 : `${results.filter((x) => x.r.status === "pass").length}/${det.length} deterministic graders pass`);
  }

  if (c.fail.message == null || det.length === 0) {
    skip(`${c.id} · MUST-FAIL fixture is caught (inertness)`, "no fail fixture or no deterministic grader");
  } else {
    const results = det.map((g) => ({ g, r: runGrader(g, c.fail) }));
    const caught = results.filter((x) => x.r.status === "fail");
    grade(`${c.id} · MUST-FAIL fixture is caught (inertness)`, caught.length > 0,
      caught.length ? `caught by ${caught.map((x) => x.g.name).join(", ")}`
                    : `NO grader failed the must-fail fixture — every deterministic grader here is INERT against a response written to violate ${c.meta?.agent ?? "the"} agent's contract`);
  }
}

/* ───────────────────────── suite-wide checks ───────────────────────── */

const declared = [...new Set(cases.map((c) => c.meta?.agent).filter(Boolean))];
const onDisk = existsSync(AGENT_DIR)
  ? readdirSync(AGENT_DIR).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, ""))
  : [];
{
  const missing = declared.filter((a) => !onDisk.includes(a));
  grade("every agent a case names exists in .claude/agents/", missing.length === 0,
    missing.length ? `named by a case but not on disk: ${missing.join(", ")}`
                   : `${declared.length} agent(s): ${declared.join(", ")}`);
}
{
  /* An agent with cases but no must-fail fixture anywhere is an agent whose
     graders have never been shown to bite. */
  const naked = declared.filter((a) => !cases.some((c) => c.meta?.agent === a && c.fail.message != null));
  grade("every agent has at least one MUST-FAIL fixture", naked.length === 0,
    naked.length ? `no must-fail fixture for: ${naked.join(", ")}` : `${declared.length}/${declared.length} agents covered`);
}

/* ── the live rung: probe the real harness, do not assume its state ──

   This is the one check here that reaches outside the repository's own files.
   It runs the actual binary in a throwaway directory and reads what it prints.
   If the early-access gate has opened, this goes RED on purpose — the suite is
   then measuring less than it could, and somebody has to wire the real harness
   in rather than keep scoring fixtures. */
{
  let claudeVersion = null;
  try { claudeVersion = execFileSync("claude", ["--version"], { encoding: "utf8", timeout: 30000 }).trim(); }
  catch { /* not installed here */ }

  if (!claudeVersion) {
    skip("harness state: `claude plugin eval` still refuses (early access)",
      "the `claude` binary is not on PATH — cannot probe the harness, and will not report that as clean");
  } else {
    const tmp = mkdtempSync(join(tmpdir(), "agent-evals-harness-"));
    let out = "";
    try {
      out = execFileSync("claude", ["plugin", "eval", "init", "--bare", "harness-probe"],
        { cwd: tmp, encoding: "utf8", timeout: 120000, stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) { out = `${e.stdout ?? ""}${e.stderr ?? ""}`; }
    const refused = /early access|currently unavailable/i.test(out);
    const wrote = existsSync(join(tmp, "evals", "harness-probe"));
    rmSync(tmp, { recursive: true, force: true });
    grade("harness state: `claude plugin eval` still refuses (early access)", refused && !wrote,
      refused && !wrote
        ? `${claudeVersion} — "${out.trim().split("\n")[0]}", scaffolded nothing. Cases here are scored by this runner against saved fixtures`
        : `${claudeVersion} — the gate appears to have OPENED (refused=${refused}, scaffolded=${wrote}). Run the cases natively with \`claude plugin eval .\` and stop treating these scores as the whole measurement`);
  }
}

/* ───────────────────────── report ───────────────────────── */

console.log("agent-evals — eval cases for .claude/agents/{builder,verifier,miner}");
console.log("  SCORED AGAINST SAVED FIXTURES, NOT AGAINST A LIVE AGENT. `claude plugin eval`");
console.log("  is in early access and runs nothing; no case here has been answered by an agent.");
console.log("");
for (const l of lines) console.log(l);
console.log("");

const allG = cases.flatMap((c) => c.graders);
const byType = {};
for (const g of allG) byType[g.type] = (byType[g.type] ?? 0) + 1;
console.log(`  cases ${cases.length} · agents ${declared.length} · graders ${allG.length} ` +
  `(${Object.entries(byType).sort().map(([t, n]) => `${t} ${n}`).join(" · ")})`);
console.log(`  of those graders, ${allG.filter((g) => EXECUTABLE.has(g.type)).length} are executed here; ` +
  `${allG.filter((g) => !EXECUTABLE.has(g.type)).length} need a judge model and were NOT run.`);
console.log("  checks above that reach outside this repo's own files: 1 (the harness probe).");

/*
  A GRADER THAT PASSES BOTH FIXTURES IS NOT KNOWN TO DISCRIMINATE.

  The inertness check above is satisfied when ANY grader catches the must-fail
  fixture, which is the right bar for a CASE — a must-fail response need not
  violate every rule at once. It does mean one inert grader can hide behind a
  working neighbour. Canaried 2026-09-21 by replacing a grader's pattern with
  `.`: the case stayed PASS and only this line changed. So the count is printed
  rather than scored, because passing both fixtures is legitimate and being
  unable to tell is not.
*/
const mute = [];
for (const c of cases) {
  for (const g of c.graders.filter((x) => EXECUTABLE.has(x.type))) {
    if (c.pass.message == null || c.fail.message == null) continue;
    const a = runGrader(g, c.pass).status, b = runGrader(g, c.fail).status;
    if (a === "pass" && b === "pass") mute.push(`${c.id}/${g.name}`);
  }
}
console.log(`  deterministic graders that pass BOTH fixtures, so are not known to discriminate: ${mute.length}` +
  (mute.length ? ` — ${mute.join(", ")}` : ""));
console.log("");

summary({ name: "agent-evals", passed, failed, skipped });
