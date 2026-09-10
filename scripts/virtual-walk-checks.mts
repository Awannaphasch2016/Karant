/**
 * #74 — the virtual happy path for /solver-live, checked rather than watched.
 *
 * TWO HALVES, one summary line.
 *
 * STATIC (always runs, no database, no vendor):
 *   · `resolveStationProvider` — the flag means live by default, virtual only
 *     in development, and REFUSED (not either path) in production / on Vercel.
 *   · The recorded Execute fixture in BOTH states, against the REAL checker:
 *     pass 1 carries run 7450ad44's `@/`-without-`paths` defect and
 *     `checkBuildability` must raise EXACTLY one blocking finding for it; the
 *     repair-pass fixture must clear it. A rule that fires on both states is
 *     noise; one that fires on neither is decoration.
 *   · The fixture ships neither README.md nor build.log — packageRun composes
 *     the README, and an absent build.log is what makes the archive's banner
 *     chooser pick the not-built banner instead of claiming an exit 0 nobody
 *     produced.
 *   · The wire shape survives the same `validateBundle` the live path uses.
 *   · LiveClient.tsx never says "virtual" — the page cannot tell which
 *     provider it is talking to, which is the seam's whole claim.
 *
 * LIVE (a full walk; needs a dev server STARTED WITH the virtual provider):
 *   Drives a real feature_development run over /api/factory-v2/* exactly as
 *   scripts/v2-drive.mjs would, then asserts what the issue promises: the walk
 *   ends in a packaged archive, usage_ledger holds ZERO rows for the run, and
 *   the run's gate.opened events carry the line's three decision-point ids.
 *   Gated behind KARANT_VIRTUAL_WALK=1 because it writes real rows; without it
 *   the live checks are counted SKIPPED, not passed.
 *
 *     KARANT_STATION_PROVIDER=virtual npm run dev        # the server
 *     KARANT_VIRTUAL_WALK=1 npm run virtual-walk-checks  # the walk
 *
 * Run: npm run virtual-walk-checks
 */
import { readFileSync } from "node:fs";
import {
  resolveStationProvider,
  parseBriefDecisions,
  virtualStationNote,
  virtualExecuteText,
  VIRTUAL_NOTE_MARKER,
} from "../src/lib/factory/v2-virtual.ts";
import { demoRepoFiles } from "../src/lib/factory/demo-repo.ts";
import { checkBuildability, blockingOf } from "../src/lib/factory/buildability.ts";
import { validateBundle, type ProposedFile } from "../src/lib/factory/bundle.ts";
import { WORKFLOW_TYPES, FUNCTION_IDS } from "../src/lib/factory/v2-model.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
let skipped = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  PASS  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; console.log(`  FAIL  ${name}${detail ? `  —  ${detail}` : ""}`); }
};
const skip = (name: string, why: string) => {
  skipped++;
  console.log(`  SKIP  ${name}  —  ${why}`);
};

console.log("\nProvider resolution — the flag, and where it is refused\n");

check("no flag → live", resolveStationProvider({ NODE_ENV: "development" }) === "live");
check("a value that is not 'virtual' → live (never a guess)",
  resolveStationProvider({ KARANT_STATION_PROVIDER: "banana", NODE_ENV: "development" }) === "live");
check("virtual in development → virtual",
  resolveStationProvider({ KARANT_STATION_PROVIDER: "virtual", NODE_ENV: "development" }) === "virtual");
check("virtual in production → REFUSED, not either path",
  resolveStationProvider({ KARANT_STATION_PROVIDER: "virtual", NODE_ENV: "production" }) === "virtual_refused");
check("virtual on Vercel → REFUSED even under NODE_ENV=development",
  resolveStationProvider({ KARANT_STATION_PROVIDER: "virtual", NODE_ENV: "development", VERCEL: "1" }) === "virtual_refused");

console.log("\nThe recorded Execute fixture, against the REAL checker — both states\n");

const BRIEF = [
  "Build us a customer portal.",
  "",
  "Decisions taken by the client (binding):",
  "- refunds above ฿4,500 · dual require manager approval", // guard-allow:no-thai-in-ui — fixture brief; a baht amount is data, not a label
  "- design direction: C",
  "- design refinement: B3",
  "- account deletion means: hard",
].join("\n");

const decisions = parseBriefDecisions(BRIEF);
check("the appended decision bullets are recovered from the brief",
  decisions.length === 4 &&
    decisions.some((d) => d.value === "฿4,500 · dual") && // guard-allow:no-thai-in-ui — same fixture value read back
    decisions.some((d) => d.value === "B3") &&
    decisions.some((d) => d.value === "hard"),
  decisions.map((d) => d.value).join(" | "));
check("a brief with no decision block yields no decisions (defaults apply)",
  parseBriefDecisions("Build us a customer portal.").length === 0);

type Turn = { entry?: string; files?: ProposedFile[]; closed?: string[]; open?: string[] };
const pass1 = JSON.parse(virtualExecuteText({ brief: BRIEF, iteration: 1, openItemIds: [] })) as Turn;
const pass2 = JSON.parse(
  virtualExecuteText({ brief: BRIEF, iteration: 2, openItemIds: ["h1", "i1-1"] }),
) as Turn;

const blocking1 = blockingOf(checkBuildability(pass1.files ?? []));
check("pass 1 raises EXACTLY one blocking finding", blocking1.length === 1,
  blocking1.map((f) => f.id).join(", ") || "none");
check("…and it is the 7450ad44 defect, alias-without-paths",
  blocking1.length === 1 && blocking1[0].id === "alias-without-paths");

const blocking2 = blockingOf(checkBuildability(pass2.files ?? []));
check("the repair pass clears it — zero blocking findings (the canary pair)",
  blocking2.length === 0, blocking2.map((f) => f.id).join(", ") || "none");

check("the fixture ships NO build.log — absence chooses the honest banner",
  (pass1.files ?? []).every((f) => f.path !== "build.log") &&
    (pass2.files ?? []).every((f) => f.path !== "build.log"));
check("the fixture ships NO README.md — packageRun composes the real one",
  (pass1.files ?? []).every((f) => f.path !== "README.md"));
check("the wire shape survives the live path's own validateBundle",
  validateBundle({ proposed: pass1.files ?? [], entry: pass1.entry ?? "" }).files.length ===
    (pass1.files ?? []).length);
check("pass 2 closes the open items it was handed; pass 1 closes nothing",
  JSON.stringify(pass2.closed) === JSON.stringify(["h1", "i1-1"]) &&
    (pass1.closed ?? []).length === 0);
check("the decisions steer the files: the recorded threshold lands in refunds/page.tsx",
  ((pass2.files ?? []).find((f) => f.path === "app/refunds/page.tsx")?.content ?? "")
    .includes("฿4,500")); // guard-allow:no-thai-in-ui — asserting the fixture value round-tripped

console.log("\nThe recorded notes\n");

const feature = WORKFLOW_TYPES.find((w) => w.id === "feature_development");
const noteStations = (feature?.uses ?? []).map((n) => FUNCTION_IDS[n - 1]).filter((s) => s !== "execute");
check("every non-Execute feature_development station has a note that names itself recorded",
  noteStations.length === 10 &&
    noteStations.every((s) => virtualStationNote("feature_development", s).startsWith(VIRTUAL_NOTE_MARKER)));
check("an unscripted line still gets a note, and it still names itself recorded",
  virtualStationNote("bug_fixing", "evaluate").startsWith(VIRTUAL_NOTE_MARKER));

console.log("\nThe page cannot tell\n");

const liveClient = readFileSync("src/app/(app)/solver-live/LiveClient.tsx", "utf8");
check("LiveClient.tsx never mentions the provider — no `virtual` in the page",
  !/virtual/i.test(liveClient));

/* ---------------------------------------------------------------------------
   THE LIVE WALK — real rows, zero ledger rows. Gated: it writes a run.
--------------------------------------------------------------------------- */
console.log("\nThe live walk\n");

const LIVE_CHECKS = [
  "walk: a full virtual walk packages an archive",
  "walk: every station reported $0 and not charged",
  "walk: usage_ledger holds ZERO rows for the run",
  "walk: gate.opened events carry the line's three decision-point ids",
] as const;

if (process.env.KARANT_VIRTUAL_WALK !== "1") {
  for (const name of LIVE_CHECKS) skip(name, "KARANT_VIRTUAL_WALK=1 not set (needs a dev server started with KARANT_STATION_PROVIDER=virtual)");
} else {
  const { createClient } = await import("@supabase/supabase-js");
  const APP = (process.env.KARANT_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const email = process.env.KARANT_TEST_USER_EMAIL ?? process.env.KARANT_DRIVE_EMAIL;
  const password = process.env.KARANT_TEST_USER_PASSWORD ?? process.env.KARANT_DRIVE_PASSWORD;
  if (!url || !key || !email || !password) {
    /* A refusal, not a result — CLAUDE.md: no summary line on missing env. */
    console.error("virtual-walk-checks: KARANT_VIRTUAL_WALK=1 but the Supabase URL/key or the test user's credentials are blank");
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data: session, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError || !session?.session) {
    console.error(`virtual-walk-checks: sign-in refused: ${signInError?.message ?? "no session"}`);
    process.exit(1);
  }
  const token = session.session.access_token;
  const api = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${APP}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, ...(await res.json()) };
  };

  const projects = await api("GET", "/api/factory-v2/projects");
  const projectId = projects?.projects?.[0]?.id;
  if (!projectId) {
    console.error("virtual-walk-checks: no project visible to the test user");
    process.exit(1);
  }

  const started = await api("POST", "/api/factory-v2/runs", {
    workflowId: "feature_development",
    projectId,
    brief: BRIEF,
    outputName: "virtual-walk",
  });
  if (!started.ok) {
    console.error(`virtual-walk-checks: startRun refused: ${started.message}`);
    process.exit(1);
  }
  const runId: string = started.runId;
  console.log(`  run ${runId}`);

  let allZero = true;
  let packagedOk = false;
  for (const station of feature?.uses ?? []) {
    const moved = await api("POST", `/api/factory-v2/runs/${runId}/advance`, { station });
    if (!moved.ok) { console.error(`  advance ${station} refused: ${moved.message}`); break; }
    const stationId = FUNCTION_IDS[station - 1];
    for (;;) {
      const r = await api("POST", `/api/factory-v2/runs/${runId}/station`, { station, modelId: null });
      if (!r.ok) { console.error(`  station ${station} refused: ${r.message}`); allZero = false; break; }
      if ((r.usd ?? 0) !== 0 || r.charged) allZero = false;
      console.log(`  station ${station} (${stationId}): $${r.usd ?? 0}${r.charged ? " CHARGED" : ""}` +
        (r.blocking !== undefined ? ` · blocking ${r.blocking}` : "") +
        (r.buildState ? ` · build ${r.buildState}` : ""));
      if (r.done === false && !r.askRaised) continue;
      break;
    }
    for (const d of (feature?.decisions ?? []).filter((d) => FUNCTION_IDS[station - 1] === d.at)) {
      const rec = await api("POST", `/api/factory-v2/runs/${runId}/decision`, { decisionId: d.id, station });
      console.log(`  decision ${d.id}: ${rec.ok ? "recorded" : `REFUSED — ${rec.message}`}`);
    }
  }
  await api("POST", `/api/factory-v2/runs/${runId}/finish`);
  const packed = await api("POST", `/api/factory-v2/runs/${runId}/package`);
  packagedOk = Boolean(packed.ok && packed.filename && packed.url);

  check(LIVE_CHECKS[0], packagedOk, packed.ok ? `${packed.filename} (${packed.bytes} bytes)` : packed.message);
  check(LIVE_CHECKS[1], allZero);

  const { data: ledger, error: ledgerError } = await supabase
    .from("usage_ledger").select("id").eq("run_id", runId);
  check(LIVE_CHECKS[2], !ledgerError && (ledger ?? []).length === 0,
    ledgerError ? ledgerError.message : `${(ledger ?? []).length} row(s)`);

  const { data: events, error: eventsError } = await supabase
    .from("run_events").select("type, payload").eq("run_id", runId).eq("type", "gate.opened");
  const points = new Set(
    (events ?? [])
      .map((e) => String((e.payload as Record<string, unknown>)?.decision_point ?? ""))
      .map((p) => p.replace(/^feature_development\./, ""))
      .filter(Boolean),
  );
  check(LIVE_CHECKS[3],
    !eventsError && points.size === 3 &&
      ["requirements_scope", "design_tradeoffs", "release_readiness"].every((p) => points.has(p)),
    eventsError ? eventsError.message : [...points].join(", "));
}

summary({ name: "virtual-walk-checks", passed, failed, skipped });
