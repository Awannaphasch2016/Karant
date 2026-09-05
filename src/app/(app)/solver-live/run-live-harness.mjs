/*
  PROTOTYPE — builds and runs the live driver's harness with the REAL server
  actions replaced by actions.mock.ts (esbuild alias plugin; CLI --alias
  cannot rewrite a relative import).   node src/app/(app)/solver-live/run-live-harness.mjs
*/

import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const out = join(mkdtempSync(join(tmpdir(), "solver-live-harness-")), "harness.mjs");
const mock = resolve("src/app/(app)/solver-live/actions.mock.ts");

await build({
  entryPoints: ["src/app/(app)/solver-live/harness.tsx"],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: out,
  jsx: "automatic",
  alias: { "@": "./src" },
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
  plugins: [
    {
      name: "mock-actions",
      setup(b) {
        b.onResolve({ filter: /factory-v2\/actions$/ }, () => ({ path: mock }));
      },
    },
  ],
});

const r = spawnSync("node", [out], { stdio: "inherit" });
process.exit(r.status ?? 1);
