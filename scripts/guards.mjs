#!/usr/bin/env node
/**
 * Static guards — the checks that six acceptance boxes in PHASE-1.md §A/§D call
 * "a CI grep". They run here rather than in YAML so they run identically on a
 * developer's Windows machine and in CI, and so each one can carry the reason
 * it exists.
 *
 *   node scripts/guards.mjs            # source guards only
 *   node scripts/guards.mjs --bundle   # also scan .next/static (run after build)
 *
 * Three outcomes, never two:
 *   PASS  — the check ran and found nothing
 *   FAIL  — the check ran and found something; exit code 1
 *   SKIP  — the check could not run. NEVER counted as a pass, always printed
 *           with the reason and what would make it runnable.
 *
 * An exemption is written at the offending line as a marker comment:
 *
 *     const nfkc = s.normalize('NFKC').length   // guard-allow:no-nfkc why...
 *
 * The marker names the rule id, so it exempts that one line from that one rule
 * and nothing else. A central allowlist file would rot silently; this cannot.
 *
 * THE SHAPE, since 2026-08-31: this file is the entry point and nothing else.
 * The suite lives under `scripts/guards/` — `lib/` for the file walk, comment
 * stripping, the result ledger and the grep-rule shape; `rules/` for one module
 * per family; `run.mjs` for the order they run in and how the report prints.
 * package.json still points here, and `--bundle` still works the same way.
 */

import { runGuards } from "./guards/run.mjs";

runGuards();
