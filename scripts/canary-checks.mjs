#!/usr/bin/env node
// canary-checks — calibrate the instrument against PLANTED ground truth.
//
// scripts/canary.mjs was built on 2026-09-14 and believed on its first run,
// against a case whose answer had been established by hand. That is N=1 and it
// is not calibration. buildability.ts has been canaried "in BOTH states" since
// August; this applies the same discipline to the instrument itself.
//
// Two fixtures with KNOWN answers. An instrument that cannot tell them apart is
// inert, and an inert instrument is worse than no instrument, because a reader
// stops looking.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { summary } from './lib/summary.mjs';

const CANARY = join(import.meta.dirname, 'canary.mjs');
const ENGINE = process.env.KARANT_CANARY_ENGINE ?? 'claude';
const results = [];
const check = (name, pass, detail) => { results.push({ name, pass, detail }); console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };

const fixture = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'canary-fixture-'));
  execFileSync('git', ['init', '-q', dir]);
  for (const [n, body] of Object.entries(files)) writeFileSync(join(dir, n), body);
  return dir;
};

const run = (dir, file, extra = []) => {
  try {
    return { out: execFileSync('node', [CANARY, '--engine', ENGINE, '--file', file, ...extra],
      { cwd: dir, encoding: 'utf8', timeout: 900_000 }), code: 0 };
  } catch (e) { return { out: (e.stdout ?? '') + (e.stderr ?? ''), code: e.status ?? 1 }; }
};

const PROSE = '# Fixture project\n\nThis is a calibration fixture. It exists to be read, or not read.\n';

// ── Fixture A · KNOWN POSITIVE. The file under test IS the engine's native
//    instruction file, so the correct answer is LOADS. An instrument that
//    reports "does NOT load" here has a false negative and every negative
//    verdict it has ever printed is worthless.
{
  const dir = fixture({ 'CLAUDE.md': PROSE });
  const { out } = run(dir, 'CLAUDE.md');
  check('A · known positive: instrument reports LOADS',
    / LOADS /.test(out), out.match(/(VERDICT|INVALID).*/)?.[0] ?? 'no verdict line');
  check('A · pre-probe was clean (model did not invent a phrase)',
    /pre\s+NONE ✓/.test(out), out.match(/pre\s+.*/)?.[0]);
  rmSync(dir, { recursive: true, force: true });
}

// ── Fixture B · KNOWN NEGATIVE. A file no engine reads, beside a real
//    CLAUDE.md that gives the control something to find. Correct answer is
//    "does NOT load", WITH a passing control — the two together are what
//    separate "not loaded" from "probe never worked".
{
  const dir = fixture({ 'CLAUDE.md': PROSE, 'NOTLOADED.md': PROSE });
  const { out } = run(dir, 'NOTLOADED.md');
  check('B · known negative: instrument reports does NOT load',
    /does NOT load/.test(out), out.match(/(VERDICT|INVALID).*/)?.[0] ?? 'no verdict line');
  check('B · control FOUND in the native file (probe could have succeeded)',
    /control\s+found in CLAUDE\.md ✓/.test(out), out.match(/control\s+.*/)?.[0]);
}

// ── Fixture C · the INERTNESS check. A and B must DISAGREE. If the instrument
//    returns the same verdict for a file that is read and one that is not, it
//    is measuring nothing, and A and B both "passing" would not reveal it.
{
  const a = results.find(r => r.name.startsWith('A · known positive'))?.pass;
  const b = results.find(r => r.name.startsWith('B · known negative'))?.pass;
  check('C · instrument DISCRIMINATES (A and B gave opposite verdicts)',
    a === true && b === true, a === b && a === false ? 'both fixtures failed — instrument is inert or broken' : undefined);
}

// ── Fixture D · REPEATABILITY. Same input, N draws, unanimity required. This
//    is the sponsor's bar verbatim: five runs where two agree and three do not
//    means none of the five is usable.
{
  const dir = fixture({ 'CLAUDE.md': PROSE });
  const { out, code } = run(dir, 'CLAUDE.md', ['--trials', '3']);
  check('D · 3 draws agree, and the run reports its trial count',
    /3\/3 agreeing/.test(out) && code === 0,
    out.match(/(VERDICT|INVALID).*/)?.[0] ?? `exit ${code}`);
  rmSync(dir, { recursive: true, force: true });
}

const passed = results.filter(r => r.pass).length;
summary({ name: 'canary-checks', passed, failed: results.length - passed });
