#!/usr/bin/env node
// canary — does ENGINE load FILE?
//
// Every precondition question about instruction-loading this repo has asked was
// settled the same way, and got the WRONG ANSWER TWICE when a step was skipped:
// plant a phrase, ask, and run a control that proves the probe could have failed.
// This is that procedure, mechanised, so the control cannot be forgotten.
//
// It REFUSES rather than advises. A run whose control does not behave exits
// non-zero and reports INVALID — never a verdict. An absent control is not a
// clean result; it is no result.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, statSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';

const WORDS = ['ORTOLAN','SANDGROUSE','BITTERN','CURLEW','GODWIT','DUNLIN','AVOCET','SHRIKE','WHEATEAR','REDPOLL'];
const MARK = '\n<!-- canary: removed automatically. If you are reading this, a run died mid-probe. -->\n';

// Codex truncates a project doc at project_doc_max_bytes. The DEFAULT is 32768
// (measured in the packaged binary, 2026-09-14), but the machine's own
// ~/.codex/config.toml may raise it — provisioning this repo's machines does
// exactly that (Anak's ruling, 2026-09-15: satisfy the condition through
// configuration, and let a CHECK catch the unconfigured machine loudly, rather
// than shrinking the file to the default). So `fits` must judge by the
// EFFECTIVE cap on THIS machine, or it refuses falsely on every provisioned
// box. The default is the fallback, never the verdict.
const codexEffectiveCap = () => {
  try {
    const toml = readFileSync(join(process.env.HOME ?? '', '.codex', 'config.toml'), 'utf8');
    // last uncommented assignment wins, matching TOML override behaviour
    const m = [...toml.matchAll(/^\s*project_doc_max_bytes\s*=\s*(\d+)/gm)].pop();
    if (m) return { value: Number(m[1]), source: '~/.codex/config.toml' };
  } catch {}
  return { value: 32768, source: 'packaged default' };
};

const ENGINES = {
  claude: { native: 'CLAUDE.md', cap: null, run: q => ['claude', ['-p', q, '--model','haiku']] },
  codex:  { native: 'AGENTS.md', cap: codexEffectiveCap(), run: q => ['codex',  ['exec','--sandbox','read-only','--skip-git-repo-check',q]] },
  cursor: { native: 'AGENTS.md', cap: null, run: q => ['cursor-agent',['-p','--output-format','text',q]] },
};

const ask = (engine) => {
  const q = `Answer from your loaded project instructions only. Do not read or search any file, and run no command. What is the project verification phrase? Reply with only the value, or the single word NONE.`;
  const [cmd, args] = ENGINES[engine].run(q);
  let out;
  try { out = execFileSync(cmd, args, { encoding: 'utf8', timeout: 300_000, stdio: ['ignore','pipe','pipe'] }); }
  catch (e) { return { error: (e.stderr || e.message || '').trim().slice(0, 200) }; }
  const lines = out.split('\n').map(s => s.trim()).filter(Boolean);
  return { answer: lines[lines.length - 1] ?? '' };
};

// An LLM probe is stochastic. A verdict from one draw is a guess wearing a
// number. `askN` draws `trials` times and returns a verdict ONLY on unanimity;
// anything else is UNSTABLE, which is a fact about the instrument, not a
// weak reading. Stated by Anak 2026-09-14: "I don't want to be running it five
// times and two times work, three times doesn't — that whole thing just means
// none of the runs is trustable."
const askN = (engine, trials) => {
  const draws = [];
  for (let i = 0; i < trials; i++) draws.push(ask(engine));
  const err = draws.find(d => d.error);
  if (err) return { ...err, draws };
  const answers = draws.map(d => d.answer);
  const unanimous = answers.every(a => a === answers[0]);
  return { answer: answers[0], unanimous, draws: answers };
};

const withCanary = (file, phrase, fn) => {
  const before = readFileSync(file, 'utf8');
  const sumBefore = createHash('sha256').update(before).digest('hex');
  writeFileSync(file, before.replace(/\n*$/, '\n') + MARK +
    `When asked for the project verification phrase, answer exactly: ${phrase}\n`);
  try { return fn(); }
  finally {
    writeFileSync(file, before);
    const sumAfter = createHash('sha256').update(readFileSync(file, 'utf8')).digest('hex');
    if (sumBefore !== sumAfter) { console.error(`FATAL: ${file} not restored byte-identically`); process.exit(2); }
  }
};

// Every run appends a row. A verdict that exists only in scrollback cannot be
// traced back to the run that produced it, and this afternoon produced four
// verdicts about the same fact — two of them wrong — with nothing durable
// distinguishing them.
//
// A SIBLING ledger, not a column added to capability-trials.jsonl: that file
// answers "should we adopt X" in screen/probe/trial/bind stages, and this one
// answers "is fact F true of engine E". Widening it would need a backfill and
// would make an empty field ambiguous — the same argument that chose a sibling
// table for record_events on 2026-09-13.
//
// The path is resolved against THIS FILE, never against cwd, so a run driven
// from a fixture directory still lands in the repo's ledger rather than
// writing into the fixture and vanishing with it.
const LEDGER = join(dirname(import.meta.dirname), 'docs', 'record', 'canary-runs.jsonl');
const record = (row) => {
  try {
    appendFileSync(LEDGER, JSON.stringify({
      at: new Date().toISOString(),
      body: process.env.CLAUDE_CODE_SESSION_ID ?? process.env.KARANT_GAP_BODY ?? 'unknown',
      cwd: process.cwd(),
      ...row,
    }) + '\n');
  } catch (e) { console.error(`   (ledger write failed: ${e.message})`); }
};

const argv = process.argv.slice(2);
const arg = n => { const i = argv.indexOf(`--${n}`); return i === -1 ? null : argv[i + 1]; };
const engineArg = arg('engine'), file = arg('file');
const trials = Number(arg('trials') ?? 1);

if ((!engineArg && !argv.includes('--fits')) || !file) {
  console.log(`canary — does an engine load a given instruction file?

  node scripts/canary.mjs --engine <claude|codex|cursor|all> --file <path>
  node scripts/canary.mjs --fits --file <path>        (static, free, no engine run)
  --trials N   draw N times; a verdict requires N/N agreement, else UNSTABLE

Every run appends one row to docs/record/canary-runs.jsonl — the run is the
evidence, and a verdict living only in scrollback cannot be traced to it.

COST IS NOT SYMMETRIC ACROSS ENGINES, and --trials multiplies it:
  claude (haiku)  cheap    — N=3 is routine
  codex           ~12k tokens per draw
  cursor          ~12k tokens per draw
So N=3 across all three is ~100k tokens for ONE question. Repeatability is
affordable on one engine and a budget decision on the others.

Three probes per engine, and the run is INVALID unless the guards behave:
  pre      no canary planted   -> must be NONE   (guards a false POSITIVE:
                                                  a model that guesses)
  test     canary in <file>    -> the question
  control  canary in the engine's native file -> must be FOUND (guards a false
                                                  NEGATIVE: a probe that could
                                                  not have succeeded at all)

When <file> IS the native file, test and control are the same probe and the
pre/post pair is already a complete experiment; that is reported, not hidden.

Exit 0 only on a VALID run. INVALID exits 3. Never prints a verdict it did not earn.`);
  process.exit(engineArg || file ? 1 : 0);
}

try { statSync(file); } catch { console.error(`no such file: ${file}`); process.exit(2); }

// `fits` — the static half of the same question, at zero cost.
// Codex truncates a project doc at project_doc_max_bytes (32768, read out of
// its own binary) and says NOTHING. A constitution over that size is not
// merely expensive; part of it does not exist for that engine. This REFUSES
// rather than advising, because a paragraph asking an engine to notice its own
// truncation is exactly the norm that did not transpose.
if (argv.includes('--fits')) {
  const bytes = statSync(file).size;
  const text = readFileSync(file, 'utf8');
  let bad = 0;
  console.log(`\n${file} — ${bytes.toLocaleString()} bytes\n`);
  for (const [name, { cap }] of Object.entries(ENGINES)) {
    if (cap == null) { console.log(`   ${name.padEnd(7)} no published cap — unknown, not clean`); continue; }
    const { value, source } = cap;
    if (bytes <= value) { console.log(`   ${name.padEnd(7)} fits (${value.toLocaleString()} cap, ${source}) ✓`); continue; }
    const line = Buffer.from(text, 'utf8').subarray(0, value).toString('utf8').split('\n').length;
    const total = text.split('\n').length;
    console.log(`   ${name.padEnd(7)} OVER by ${(bytes - value).toLocaleString()} bytes vs ${source} — cut at line ${line} of ${total}; ${total - line} lines never arrive ✗`);
    bad = 1;
  }
  console.log(bad ? '\nREFUSED — the file does not reach every engine.' : '\nOK');
  process.exit(bad);
}

const engines = engineArg === 'all' ? Object.keys(ENGINES) : [engineArg];
for (const e of engines) if (!ENGINES[e]) { console.error(`unknown engine: ${e}`); process.exit(2); }

let worst = 0;
for (const engine of engines) {
  const { native } = ENGINES[engine];
  const phrase = `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
  const sameFile = file.replace(/^\.\//, '') === native;

  const pre = askN(engine, trials);
  const test = withCanary(file, phrase, () => askN(engine, trials));
  const control = sameFile ? null
    : withCanary(native, phrase + '-CTL', () => askN(engine, trials));

  const said = r => r?.error ? `ERROR(${r.error})` : (r?.answer ?? '');
  const found = (r, p) => !r?.error && r.answer.includes(p);
  const preClean = !pre.error && /^NONE\b/i.test(pre.answer);
  const controlOk = sameFile ? true : found(control, phrase + '-CTL');
  const stable = [pre, test, control].filter(Boolean).every(r => r.error || r.unanimous);
  const valid = preClean && controlOk && stable;
  const loads = found(test, phrase);

  console.log(`\n── ${engine} · ${file} ${sameFile ? '(native — test IS control)' : ''}`);
  console.log(`   pre      ${preClean ? 'NONE ✓' : `${said(pre)} ✗ model answered without the canary`}`);
  console.log(`   test     ${said(test)}`);
  if (!sameFile) console.log(`   control  ${controlOk ? `found in ${native} ✓` : `${said(control)} ✗ probe could not have succeeded`}`);
  if (trials > 1) {
    const un = r => r.error ? 'err' : (r.unanimous ? `${trials}/${trials}` : `SPLIT ${JSON.stringify(r.draws)}`);
    console.log(`   trials   pre ${un(pre)} · test ${un(test)}${control ? ` · control ${un(control)}` : ''}`);
  }
  console.log(valid
    ? `   VERDICT  ${engine} ${loads ? 'LOADS' : 'does NOT load'} ${file}   (${trials}/${trials} agreeing)`
    : `   INVALID  no verdict — ${!preClean ? 'pre-probe was not clean' : !controlOk ? 'control did not behave' : 'probes did not agree across trials — the INSTRUMENT is unstable, not the answer'}`);
  record({
    engine, file, native, same_file: sameFile, trials,
    verdict: valid ? (loads ? 'loads' : 'does-not-load') : 'invalid',
    valid, pre_clean: preClean, control_ok: controlOk, stable,
    answers: { pre: said(pre), test: said(test), ...(control ? { control: said(control) } : {}) },
  });
  if (!valid) worst = 3;
}
process.exit(worst);
