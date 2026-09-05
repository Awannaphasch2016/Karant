/*
  PROTOTYPE — the "repository" a viewer downloads at the end of the showcase.
  `buildZip` has no Node dependency (see src/lib/factory/zip.ts), so it runs
  in the browser exactly like it runs in the real Factory V2 archive path.
  Nothing here is uploaded or persisted — the zip is assembled client-side.

  The FILE SET comes from `src/lib/factory/demo-repo.ts` — extracted for #74 so
  the virtual station provider can hand the same decision-driven files to a
  REAL run server-side. This wrapper keeps the two files the virtual provider
  must not ship: a README composed here (packageRun composes the real one from
  the run's rows) and a fixture `build.log` (on a real run the banner is chosen
  from build.log, so only a log a machine actually wrote may exist). Both are
  fine HERE, where nothing pretends to be a run.
*/

import { buildZip } from "@/lib/factory/zip";
import { AI_DRAFT_BANNER_BUILT } from "@/lib/ai/draft-banner";
import {
  demoRepoFiles,
  describeDecision,
  type DemoDecision,
} from "@/lib/factory/demo-repo";

export type { DemoDecision } from "@/lib/factory/demo-repo";

export function buildDemoRepo(input: { brief: string; decisions: DemoDecision[] }): {
  filename: string;
  blob: Blob;
} {
  const readme = [
    "# Customer portal (demo)",
    "",
    AI_DRAFT_BANNER_BUILT,
    "",
    "## The request",
    "",
    input.brief,
    "",
    "## Decisions recorded during this run",
    "",
    ...(input.decisions.length
      ? input.decisions.map((d) => `- ${d.label} — ${describeDecision(d.value)}`)
      : ["- none recorded"]),
    "",
    "## What's in this scaffold",
    "",
    "- `app/page.tsx` — home, linking to the two flows below",
    "- `app/refunds/page.tsx` — the manager-approval threshold recorded above",
    "- `app/account/page.tsx` — the delete-account semantics recorded above",
    "- `components/Portal.tsx` — shared header, coloured in the chosen direction",
    "",
    "## How to run",
    "",
    "```bash",
    "npm install",
    "npm run dev",
    "```",
    "",
    "See `build.log` for what the composing machine printed.",
    "",
    "---",
    "solver-showcase prototype — generated in your browser for this demo.",
    "Nothing here was uploaded, installed, or persisted anywhere.",
  ].join("\n");

  const buildLog = ["$ next build", "", "✓ Compiled successfully", "", "exit code 0", ""].join("\n"); // guard-allow:no-empty-tail-separator — a JOIN of fixture log lines (blank lines), not a splitter ladder

  const zip = buildZip([
    { path: "README.md", content: readme },
    // The fix from the incident surface, applied — not just described.
    ...demoRepoFiles({ decisions: input.decisions, tsconfigPaths: true }),
    { path: "build.log", content: buildLog },
  ]);

  return {
    filename: "customer-portal-demo.zip",
    blob: new Blob([zip as BlobPart], { type: "application/zip" }),
  };
}
