/**
 * The ONE final line of every `*-checks` script (and `guards`).
 *
 * Decided by Anak, 2026-08-21: the LAST line of stdout is
 *
 *     SUMMARY <name> <passed>/<total>
 *     SUMMARY <name> <passed>/<total> · <failed> failed
 *     SUMMARY <name> <passed>/<total> · <failed> failed · <skipped> skipped
 *
 * where <name> is the npm script name (e.g. `factory-checks`), total is
 * passed + failed, and skipped is counted SEPARATELY — a skipped check has not
 * passed and is not in the denominator. The process exits 1 iff failed > 0.
 *
 * A refusal (missing env, an interlock, no fixture row) is NOT a result and must
 * not print this line: exit non-zero with the reason and nothing else.
 *
 * Plain JS with no dependency, so both `.mjs` and `.mts` scripts import it as
 * `./lib/summary.mjs`. Pass `{ exit: false }` to get the code back instead of
 * exiting, for a script that still has cleanup to run.
 */
export function summary({ name, passed, failed, skipped = 0, exit = true }) {
  if (typeof name !== "string" || !name) throw new Error("summary(): name is required");
  for (const [k, v] of Object.entries({ passed, failed, skipped })) {
    if (!Number.isInteger(v) || v < 0) throw new Error(`summary(): ${k} must be a non-negative integer, got ${v}`);
  }
  const total = passed + failed;
  let line = `SUMMARY ${name} ${passed}/${total}`;
  if (failed > 0) line += ` · ${failed} failed`;
  if (skipped > 0) line += ` · ${skipped} skipped`;
  console.log(line);
  const code = failed > 0 ? 1 : 0;
  if (exit) process.exit(code);
  return code;
}
