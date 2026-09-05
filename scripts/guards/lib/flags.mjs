/**
 * Command-line flags, read once so no rule module parses argv itself.
 *
 *   node scripts/guards.mjs            # source guards only
 *   node scripts/guards.mjs --bundle   # also scan .next/static (run after build)
 */

export const SCAN_BUNDLE = process.argv.includes("--bundle");
