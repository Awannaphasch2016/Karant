/**
 * The whole chain as one archive.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS DID NOT EXIST
 * -----------------------------------------------------------------------------
 *
 * `packageRun` is called from exactly one place — `FactoryV2.tsx`, the walker
 * for a STANDALONE run. The chain walk never called it and the run detail page
 * only lists artifacts, so a chained line could not be packaged from anywhere.
 * Measured on chain `630ca903`: three finished lines, thirty-nine artifacts
 * including a `build.log` and a working Next.js project, and no way to download
 * any of it.
 *
 * -----------------------------------------------------------------------------
 * ONE REPOSITORY, WITH THE APPLICATION AT THE ROOT
 * -----------------------------------------------------------------------------
 *
 * There is a real collision to solve: on chain `630ca903` both
 * `feature_development` and `documentation` produced their own `package.json`,
 * `app/page.tsx` and `README.md`. Merged flat, one silently overwrites the
 * other and the archive still looks complete.
 *
 * The first version dodged that by giving every line its own folder. That was
 * wrong, and it was said so plainly: a chain produces ONE thing, and three
 * sibling folders make a reader hunt for which of them is the product — none of
 * them being a repository you can open and run.
 *
 * So the line that built the application is the ROOT, and every other line
 * lands under `docs/<line>/`. Nothing collides, because nothing shares a
 * namespace; nothing is dropped; and the thing a person opens is a repository.
 *
 * The root's banner comes from the ROOT's build log. Another line's build log
 * travels as a document inside its own folder, so no line's claim about
 * execution is ever applied to another line's work.
 *
 * -----------------------------------------------------------------------------
 * NO MODEL CALL, AND NOTHING NEW IS WRITTEN
 * -----------------------------------------------------------------------------
 *
 * Pure assembly from bytes already in storage. It spends nothing, and it is a
 * route rather than a stored artifact for the reason the summary is:
 * `workflow_artifacts.run_id` is NOT NULL and there is no `chain_id`.
 */

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { STATION_NOTE_PREFIX, archivePathForNote } from "@/lib/factory/v2-model";
import { downloadUrl } from "@/lib/factory/engine";
import { composeRepo, summariseBuildLog, type RepoNote } from "@/lib/factory/v2-repo";
import { buildZip, type ZipFile } from "@/lib/factory/zip";
import { toSafeStem } from "@/lib/factory/key";
import { chainLogStem } from "@/lib/factory/chain-logs";
import { AI_DRAFT_BANNER_MANY } from "@/lib/ai/draft-banner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const chainId = (url.searchParams.get("chainId") ?? "").trim();
  if (!chainId) {
    return NextResponse.json({ error: "chainId is required." }, { status: 400 });
  }

  const supabase = await createClient();

  const { data: chain, error: chainError } = await supabase
    .from("run_chains")
    .select("id, prompt, plan_lines, output_name")
    .eq("id", chainId)
    .maybeSingle();
  if (chainError) return NextResponse.json({ error: chainError.message }, { status: 500 });
  /* Absent and forbidden answer alike. RLS is the boundary. */
  if (!chain) return NextResponse.json({ error: "No such chain." }, { status: 404 });

  const planLines = (chain.plan_lines ?? []) as string[];
  const { data: runs } = await supabase
    .from("runs").select("id, workflow_row").eq("chain_id", chainId);
  const runIds = (runs ?? []).map((r) => r.id as string);

  const { data: artifacts } = runIds.length
    ? await supabase.from("workflow_artifacts")
        .select("run_id, filename, r2_key").in("run_id", runIds)
    : { data: [] as { run_id: string; filename: string; r2_key: string }[] };

  const stem = toSafeStem((chain.output_name as string | null) || "chain");
  const entries: ZipFile[] = [];

  /*
    THE ROOT. `composeRepo`'s shape one level up: what a reader meets first is a
    README saying what this is, with the whole-chain summaries beside it.
  */
  const summaryStem = chainLogStem(chain.output_name as string | null);
  const base = url.origin;
  for (const fmt of ["md", "html"] as const) {
    try {
      const res = await fetch(
        `${base}/api/chains/summary?chainId=${chainId}${fmt === "html" ? "&format=html" : ""}`,
        { headers: { cookie: request.headers.get("cookie") ?? "" } },
      );
      if (res.ok) {
        entries.push({ path: `${stem}/${summaryStem}.${fmt}`, content: await res.text() });
      }
    } catch {
      /* A summary that could not be fetched is a MISSING FILE, not a failed
         archive. The deliverables are the point and they are all below. */
    }
  }

  /*
    =========================================================================
    ONE REPOSITORY. THE APPLICATION IS THE ROOT.
    =========================================================================

    The first version of this route gave every line its own folder, to dodge a
    real collision: `feature_development` and `documentation` each produced a
    `package.json`, an `app/page.tsx` and a `README.md`, and merging them at the
    root would let one silently overwrite the other.

    Dodging it that way was wrong. A chain produces ONE thing — an application —
    and the other lines are what was written AROUND it: a plan, a readme, a
    summary. Three sibling folders make a reader hunt for which one is the
    product, and none of them is a repository you can open and run.

    So the line that built the application is the root, and every other line
    lands under `docs/<line>/`. Nothing collides because nothing shares a
    namespace, and nothing is dropped.

    WHICH LINE IS THE APPLICATION: the first, in the order the person planned,
    whose deliverables include a `package.json`. Derived rather than named —
    hard-coding `feature_development` would be a fact about one chain written
    into every chain, and `0055` widened the line list to ten. A chain with no
    such line has no root repository, and then the whole chain becomes documents
    rather than pretending one of them is an app.
  */
  type Gathered = {
    line: string;
    deliverables: { path: string; content: string }[];
    notes: RepoNote[];
    buildLog: string | null;
  };
  const gathered: Gathered[] = [];

  for (const line of planLines) {
    const run = (runs ?? []).find((r) => r.workflow_row === line);
    if (!run) continue;
    const mine = (artifacts ?? []).filter((a) => a.run_id === run.id);

    const g: Gathered = { line, deliverables: [], notes: [], buildLog: null };
    for (const a of mine) {
      const filename = a.filename as string;
      let content: string;
      try {
        const res = await fetch(downloadUrl(a.r2_key as string, filename, "text/plain"));
        if (!res.ok) continue;
        content = await res.text();
      } catch {
        /* One unreadable object must not lose the other thirty-eight. */
        continue;
      }
      if (filename === "build.log") g.buildLog = content;
      if (filename.startsWith(STATION_NOTE_PREFIX)) {
        g.notes.push({ path: archivePathForNote(filename), content });
      } else {
        g.deliverables.push({ path: filename, content });
      }
    }
    gathered.push(g);
  }

  const primary =
    gathered.find((g) => g.deliverables.some((f) => f.path === "package.json"))
    ?? null;

  /*
    The primary line's notes stay at `docs/`, which is where `v2-repo.ts` puts
    them and where its README links them. Every other line is namespaced by its
    own name — including its DELIVERABLES, because a second `package.json` in a
    repository root is a file somebody will try to install.
  */
  const notes: RepoNote[] = [];
  for (const g of gathered) {
    if (primary && g.line === primary.line) {
      notes.push(...g.notes);
      continue;
    }
    for (const n of g.notes) {
      notes.push({ path: `docs/${g.line}/${n.path.replace(/^docs\//, "")}`, content: n.content });
    }
    for (const f of g.deliverables) {
      notes.push({ path: `docs/${g.line}/${f.path}`, content: f.content });
    }
    /* NO SEPARATE build.log PUSH. It is already in `deliverables` — it is not a
       station note — and adding it again produced `build-2.log`, which
       `composeRepo` faithfully renamed rather than dropped. `buildLog` is read
       for the BANNER, not for placement. */
  }

  const repo = composeRepo({
    stem,
    brief: (chain.prompt as string) ?? "",
    /* The line whose work IS the repository. With no primary there is no
       application, and saying so beats naming one arbitrarily. */
    line: primary?.line ?? planLines[0] ?? "chain",
    runId: (runs ?? [])[0]?.id as string,
    deliverables: primary?.deliverables ?? [],
    notes,
    /*
      THE ROOT'S BANNER COMES FROM THE ROOT'S BUILD. Every other line's build
      log travels as a document under its own folder, so no line's claim is
      applied to another's work.
    */
    build: primary?.buildLog ? summariseBuildLog(primary.buildLog) : null,
  });

  /*
    NOT PREFIXED AGAIN. `composeRepo` is given `stem` and already returns every
    path underneath it — re-prefixing here produced `chain/chain/package.json`,
    an archive that unpacks to a folder containing a folder of the same name.
    The summaries above ARE prefixed, because they do not come from composeRepo.
  */
  for (const f of repo.files) {
    entries.push({ path: f.path, content: f.content });
  }

  if (entries.length === 0) {
    return NextResponse.json(
      { error: "This chain has produced nothing to package yet." },
      { status: 409 },
    );
  }

  /*
    THE ROOT README IS WRITTEN LAST, so it can count what is actually in the
    archive rather than what was expected to be.
  */
  /*
    `composeRepo` writes its own README at the repository root and this one would
    collide with it — so the chain README is named for what it is. The root
    README is the APPLICATION's, which is the file somebody opening the archive
    wants first.
  */
  entries.push({
    path: `${stem}/CHAIN.md`,
    content: [
      AI_DRAFT_BANNER_MANY.split("\n").map((l) => `> ${l}`).join("\n"),
      "",
      `# ${stem}`,
      "",
      "One request, walked across several production lines. What is at the root",
      "is the application. Everything the other lines produced is under `docs/`,",
      "in a folder named after the line that made it — more than one line can",
      "produce a `package.json`, and merged flat one would overwrite another.",
      "",
      "## Lines",
      "",
      ...planLines.map((l, i) =>
        primary && l === primary.line
          ? `${i + 1}. \`${l}\` — the application, at the root`
          : `${i + 1}. \`${l}\` — \`docs/${l}/\``),
      "",
      "## The whole-chain log",
      "",
      `- \`${summaryStem}.md\``,
      `- \`${summaryStem}.html\``,
      "",
      "Each line's own final summary travels with it. Read those for what that",
      "line did; the files above are about the chain as a whole.",
      "",
      "Nothing here has been tested and nothing has been reviewed by a person.",
      "Where a line's README says Karant ran a build, `build.log` in that folder",
      "is what it printed — a build that exits 0 is not evidence the software is",
      "correct or that the request was met.",
      "",
    ].join("\n"),
  });

  const zip = buildZip(entries);
  return new NextResponse(Buffer.from(zip), {
    status: 200,
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${stem}.zip"`,
      "cache-control": "no-store",
    },
  });
}
