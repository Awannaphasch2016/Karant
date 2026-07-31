/**
 * Load `.env.local` for the Node scripts.
 *
 * Next.js loads env files for `next dev` and `next build`. Plain `node
 * scripts/foo.mjs` does not — so `npm run db:types` right after pasting
 * DIRECT_URL into .env.local would say "not set", which is true and
 * useless. Every script that reads config imports this first.
 *
 * Uses Next.js's own loader rather than a second dotenv copy, so precedence and
 * parsing match the app exactly: `.env.development.local` > `.env.local` >
 * `.env.development` > `.env`, and a real environment variable always wins over
 * all of them. (That last part is what lets
 * `DIRECT_URL=… npm run rls-test` override the file for one command.)
 */

import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// @next/env is CommonJS and publishes no ESM named exports, so
// `import { loadEnvConfig } from "@next/env"` throws at parse time.
const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env");

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");

// dev=true so `.env.development*` is considered, matching `npm run dev`.
// The silent logger keeps "Environments: .env.local" out of script output;
// each script reports its own configuration itself.
loadEnvConfig(ROOT, true, { info: () => {}, error: () => {} });
