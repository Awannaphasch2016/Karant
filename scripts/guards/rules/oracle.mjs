/**
 * No surface module without an oracle.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

export function checkOracle() {
  /*
    NO SURFACE MODULE WITHOUT AN ORACLE.

    Anak, 2026-09-21 02:40: "we make this mistake of no test so many times
    and just like, we make a UI. We have no test. We have no oracle. Come on."

    He is right that it is a repeated mistake rather than a slip, and a
    repeated mistake is a missing constraint. The desk was built over a night
    with no suite at all, and the only thing that caught the incoherence was a
    person reading screenshots on a phone at 2am. `desk-checks` now exists —
    but nothing stopped it from not existing, and nothing stops the next
    module either.

    This is that constraint. Every module under `scripts/lib/` that a SURFACE
    depends on must be imported by at least one `*-checks` script. Import is
    the weakest honest signal available to a static guard: it cannot prove the
    module is tested WELL, only that something claims to test it. A guard that
    promised more would be the station-that-verifies-nothing failure, so this
    one is deliberately narrow and says so.

    An unchecked module is reported by NAME, because "3 modules lack a suite"
    is a number somebody scrolls past and "scripts/lib/rooms.mjs has no
    oracle" is a thing somebody fixes.
  */
  const libDir = join(ROOT, "scripts/lib");
  const EXEMPT = new Set(["summary.mjs", "files.mjs", "report.mjs"]);

  let mods = [];
  try {
    mods = readdirSync(libDir).filter((f) => f.endsWith(".mjs") && !EXEMPT.has(f));
  } catch {
    return report("no-surface-without-oracle", "SKIP", "scripts/lib/ is unreadable — UNKNOWN, not clean");
  }

  const suites = readdirSync(join(ROOT, "scripts"))
    .filter((f) => /-checks\.mjs$/.test(f))
    .map((f) => readFileSync(join(ROOT, "scripts", f), "utf8"))
    .join("\n");

  const orphans = mods.filter((m) => !suites.includes(`lib/${m}`));

  return report(
    "no-surface-without-oracle",
    orphans.length === 0 ? "PASS" : "FAIL",
    orphans.length
      ? `${orphans.length} module(s) no *-checks script imports. A surface with no oracle is a claim.`
      : `${mods.length} surface module(s), every one imported by a suite. Import is the weakest honest signal — it proves something CLAIMS to test the module, never that it tests it well.`,
    orphans.map((m) => `scripts/lib/${m}`),
  );
}
