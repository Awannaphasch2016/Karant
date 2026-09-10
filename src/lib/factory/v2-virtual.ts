/**
 * The VIRTUAL station provider — issue #74's seam.
 *
 * -----------------------------------------------------------------------------
 * REAL SPINE, RECORDED CONTENT
 * -----------------------------------------------------------------------------
 *
 * A demo of /solver-live today gambles in front of a client on eleven paid,
 * non-deterministic model calls plus a local build. The virtual provider keeps
 * every part of the run's SPINE real — `startRun`'s `runs` row, `advance`'s
 * ribbon moves, `recordDecision`'s `run_events` writes, the loop state on the
 * row, `packageRun`'s archive out of R2 — and replaces only what the model
 * would have SAID: station notes come from the recorded fixtures below, and
 * Execute's file set comes from `demo-repo.ts`'s decision-driven generator.
 *
 * Three deliberate consequences, each the honest one:
 *
 *   · NO `recordUsage` call is made — zero spend is a FACT of this provider,
 *     not a claim, so there is no row to write and none is written.
 *   · Verify still runs the REAL `checkBuildability` over what is actually in
 *     storage. The pass-1 fixture carries run 7450ad44's `@/`-without-`paths`
 *     defect ON PURPOSE, so the incident surface shows a real finding; the
 *     repair-pass fixture clears it and the same real check falls silent.
 *   · The local build is SKIPPED AND REPORTED ABSENT — never "exit 0". No
 *     build.log is written, so the archive's banner chooser picks
 *     `AI_DRAFT_BANNER`, not `_BUILT`, and the archive describes itself
 *     correctly.
 *
 * -----------------------------------------------------------------------------
 * SELECTED BY THE ENVIRONMENT, NEVER BY A BROWSER
 * -----------------------------------------------------------------------------
 *
 * `KARANT_STATION_PROVIDER=virtual` is read where the ctx is built
 * (`buildCtx`, src/lib/api/ctx.ts) — the same reason `wants_claude_md` is read
 * off the row and not taken from the client: an argument a browser could pass
 * is an argument a browser could pass on somebody else's run. The page cannot
 * tell which provider it is talking to, and `npm run virtual-walk-checks`
 * asserts LiveClient.tsx never mentions the word.
 *
 * Outside development the flag is REFUSED OUTRIGHT — `virtual_refused`, which
 * `runStation` turns into a refusal message rather than either path: running
 * live would spend money a demo flag promised not to, and running virtual
 * would put recorded content behind a production surface. A refusal is the
 * only sentence that is true in both directions (the local-build rule: a thing
 * that did not happen must not look like one that found nothing).
 */

import { demoRepoFiles, type DemoDecision } from "./demo-repo.ts";

export type StationProvider = "live" | "virtual" | "virtual_refused";

export const STATION_PROVIDER_ENV = "KARANT_STATION_PROVIDER";

/** The environment's verdict. Injectable for the check script; defaults real. */
export function resolveStationProvider(
  env: Record<string, string | undefined> = process.env,
): StationProvider {
  if (env[STATION_PROVIDER_ENV] !== "virtual") return "live";
  /* Development only, and never on Vercel — the same two conditions
     local-build.ts checks before executing anything. */
  if (env.VERCEL || env.NODE_ENV !== "development") return "virtual_refused";
  return "virtual";
}

/**
 * The decisions the driver appended to the brief, recovered as the generator's
 * vocabulary. LiveClient appends each resolution as one bullet under a
 * "Decisions taken by the client (binding):" block; the values inside those
 * sentences are the fixed ids of the scripted scenario (see demo-repo.ts), so
 * a regex per sentence shape is exact, not fuzzy. An unmatched line is simply
 * not a demo decision and is ignored — the generator has defaults.
 */
export function parseBriefDecisions(brief: string): DemoDecision[] {
  const out: DemoDecision[] = [];
  const threshold = /refunds above (.+?) require manager approval/.exec(brief);
  if (threshold) out.push({ label: "Refund threshold", value: threshold[1].trim() });
  const direction = /design direction: (\S+)/.exec(brief);
  if (direction) out.push({ label: "Design direction", value: direction[1] });
  const refinement = /design refinement: (\S+)/.exec(brief);
  if (refinement) out.push({ label: "Design refinement", value: refinement[1] });
  const deletion = /account deletion means: (\S+)/.exec(brief);
  if (deletion) out.push({ label: "Delete-account semantics", value: deletion[1] });
  return out;
}

/*
  Every fixture note opens with this line so nobody — in the transcript, in a
  resumed tab, or in the packed archive's docs/ — can mistake recorded content
  for a model's work. It is the note's own provenance, in the note.
*/
export const VIRTUAL_NOTE_MARKER =
  "> Recorded scenario — virtual station provider. No model was called and nothing was spent.";

/*
  The recorded scenario, keyed by (line, station id). Only feature_development
  is scripted in full — it is the line /solver-live walks; any other (line,
  station) pair falls back to a generic note that still names itself recorded.
  These are DATA (station note content, like model output), not UI strings.
*/
const FEATURE_NOTES: Record<string, string> = {
  trigger:
    "## Trigger\n\nThe request arrived as a typed brief. Nothing was inferred beyond its own words; the sentences below are carried forward verbatim to every later station.",
  perceive:
    "## Perceive\n\nThe brief names one deliverable — a customer portal — and three concerns: a professional, modern look; manager approval for expensive refunds; account deletion. No attachment was supplied, so the brief is the whole request.",
  interpret:
    "## Interpret\n\nThree obligations, quoted from the request:\n\n1. \"professional and modern\" — underspecified; a direction decision is raised at this line's `requirements_scope` point.\n2. \"managers approve expensive refunds\" — \"expensive\" needs a threshold, also a decision, not a guess.\n3. \"customers can delete their account\" — \"delete\" has at least three readings with different PDPA consequences.",
  reconstruct:
    "## Reconstruct\n\nThe request reconstructs as a three-page Next.js portal: home, refunds (carrying the approval threshold), account (carrying the deletion semantics). Shared chrome in one component so the chosen direction lands once.",
  evaluate:
    "## Evaluate\n\nSmallest honest scope: scaffold the three pages with the recorded decisions embedded as code, no auth and no database — both would be inventions the brief does not name. Risk noted: the deletion semantics decision is a compliance decision, not a styling one.",
  decide:
    "## Decide\n\nThis station holds the line's `design_tradeoffs` decision point. The direction, its refinement, and the delete-account semantics are put to the client rather than chosen here; whatever is recorded becomes binding on every later station.",
  plan:
    "## Plan\n\n1. Scaffold (package.json, tsconfig, next.config, layout).\n2. Shared `Portal` chrome in the chosen direction.\n3. `refunds` page embedding the recorded threshold and approval chain.\n4. `account` page embedding the recorded deletion semantics.\n\nNo acceptance-test matrix was derived on this run: the recorded scenario makes no model call, and a fabricated matrix would certify nothing.",
  verify:
    "## Verify\n\nThe stored files were read back and checked. What the checker found is appended below this note by the check itself — static analysis over the files in storage, not this scenario's words.",
  confirm:
    "## Confirm\n\nThis station holds the line's `release_readiness` decision point. The evidence in front of the person is Verify's real findings and the run's metered spend; acceptance packages the archive, refusal keeps the run open for rework.",
  continue:
    "## Continue\n\nThe run closes. The archive is packed from R2 by packageRun, and its README and banner are composed from the run's own rows — not from this note.",
};

export function virtualStationNote(workflowId: string, stationId: string): string {
  const scripted = workflowId === "feature_development" ? FEATURE_NOTES[stationId] : undefined;
  const body =
    scripted ??
    `## ${stationId}\n\nRecorded scenario note for station \`${stationId}\` on line \`${workflowId}\`. Only feature_development is scripted in full; this line runs on the generic fixture.`;
  return `${VIRTUAL_NOTE_MARKER}\n\n${body}\n`;
}

/**
 * Execute's recorded output, in the exact wire shape the live model is asked
 * for — `{ entry, files, closed, open }` — so `runStation` parses, validates
 * and stores it through the SAME code path as a real bundle.
 *
 * Pass 1 ships the planted defect and reports itself finished: that verdict is
 * part of the recorded scenario (a live run's own reading would have caught
 * the defect at Execute), because the demo's whole point is that Verify's REAL
 * check catches it and the incident surface shows a person a true finding.
 * Pass 2 — the repair pass — ships the fixed tsconfig and closes whatever the
 * run's open list carries.
 */
export function virtualExecuteText(input: {
  brief: string;
  iteration: number;
  openItemIds: string[];
}): string {
  const decisions = parseBriefDecisions(input.brief);
  const repaired = input.iteration > 1;
  return JSON.stringify({
    entry: "app/page.tsx",
    files: demoRepoFiles({ decisions, tsconfigPaths: repaired }),
    closed: repaired ? input.openItemIds : [],
    open: [],
  });
}

/** The reason Verify reports when the virtual provider skips the local build. */
export const VIRTUAL_BUILD_SKIP_REASON =
  "Virtual station provider: no build was run. Absent is the recorded fact — a fixture log claiming exit 0 would be a lie the archive repeats.";
