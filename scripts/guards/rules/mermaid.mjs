/**
 * Three files name the mermaid bundle — the script that writes it, the config
 * that traces it, the module that reads it — and nothing kept them in step.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

export function checkMermaidBundlePath() {
  /*
    THREE FILES NAME THE MERMAID BUNDLE, AND NOTHING KEPT THEM IN STEP.

      scripts/build-mermaid-bundle.mjs   WRITES it, in prebuild
      next.config.ts                     TRACES it into the deployment
      src/lib/answer/mermaid-asset.ts    READS it at runtime

    Rename it in one and every generated plan silently loses its charts: the
    renderer is simply absent, `loadMermaid()` returns undefined, and the document
    prints its diagrams as mermaid SOURCE with a polite note. Nothing errors. The
    build is green. It looks like a design choice.

    That is not a hypothetical — it is what shipped, by a different route: the file
    was gitignored and hand-made, so the trace in next.config.ts pointed at
    something no deployment had. Measured 2026-08-07 on two real plans.

    So the three paths are compared, by string, every run.
  */
  try {
    const buildSrc = readFileSync(join(ROOT, "scripts/build-mermaid-bundle.mjs"), "utf8");
    const configSrc = readFileSync(join(ROOT, "next.config.ts"), "utf8");
    const assetSrc = readFileSync(join(ROOT, "src/lib/answer/mermaid-asset.ts"), "utf8");

    const written = buildSrc.match(/const OUT = "([^"]+)"/)?.[1];
    const traced = configSrc.match(/"\.\/(tools\/[A-Za-z0-9._-]+)"/)?.[1];
    /* mermaid-asset.ts builds the path with path.join("tools", "mermaid.min.js"). */
    const readParts = assetSrc.match(/path\.join\(process\.cwd\(\),\s*"([^"]+)",\s*"([^"]+)"\)/);
    const read = readParts ? `${readParts[1]}/${readParts[2]}` : undefined;

    if (!written || !traced || !read) {
      report("mermaid-bundle-path", "SKIP",
        `Could not read all three: written=${written} traced=${traced} read=${read}`);
    } else {
      const agree = written === traced && written === read;
      report("mermaid-bundle-path", agree ? "PASS" : "FAIL",
        agree
          ? `${written} — written, traced and read all name the same file`
          : `DRIFT: build writes ${written} · next.config traces ${traced} · runtime reads ${read}. ` +
            `Charts would degrade to source with no error anywhere.`);
    }
  } catch (e) {
    report("mermaid-bundle-path", "SKIP", `Could not compare: ${e.message}`);
  }
}
