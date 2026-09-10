import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/dictionary";
import { createClient } from "@/lib/supabase/server";
import { orgFromSlug, assertSameOrg } from "@/lib/org/slug-scope";
import { canReworkAgain } from "@/lib/factory/v2-loop";
import { COMPONENTS_BY_ID, modelsFor, resolveModel, isClaudeModel } from "@/lib/ai/catalogue";
import { downloadUrl } from "@/lib/factory/engine";
import { ARCHIVE_MEDIA_TYPE } from "@/lib/factory/formats";
import { WORKFLOW_TYPES, STATION_NOTE_PREFIX, functionNumber } from "@/lib/factory/v2-model";
import { FactoryV2 } from "@/app/(app)/factory-v2/FactoryV2";
import { RunTranscript, type TranscriptStation } from "./RunTranscript";

export const dynamic = "force-dynamic";

/**
 * One run — picked back up if it is live, read back if it is over.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS PAGE HAD TO EXIST
 * -----------------------------------------------------------------------------
 *
 * A run's progress lived in the browser tab that started it. Navigate away and
 * the row stayed `running` for ever: `/factory-v2` always began a NEW run, so
 * there was no way back in and no way to finish. One was found stuck at station
 * 8 with an open item and money spent against it, visible on /agents and
 * unreachable from anywhere.
 *
 * -----------------------------------------------------------------------------
 * THE STATE COMES FROM THE DATABASE AND R2, NOT FROM MEMORY
 * -----------------------------------------------------------------------------
 *
 *   which station    `runs.current_function`
 *   which pass       `runs.segment_no`
 *   what is open     `runs.open_items`
 *   what was said    the `station-*` artifacts, read back from R2
 *
 * -----------------------------------------------------------------------------
 * A FINISHED RUN IS A DIFFERENT PAGE, NOT A DISABLED ONE
 * -----------------------------------------------------------------------------
 *
 * This mounted `FactoryV2` whatever the status was, so opening a completed run
 * from Earlier runs put a Resume button in front of a row whose stations are
 * already paid for. Pressing it would call a model again, overwrite the stored
 * files and repack the archive — on a run somebody opened to LOOK at.
 *
 * Disabling the button would not have been enough: the component's effects
 * drive the run, and they key off `paused`, which a person can clear. The state
 * machine simply should not be mounted. So a terminal status renders a
 * transcript instead, which has nothing to press.
 */

/** `runs.status` from 0001. These three mean the run is over. */
const TERMINAL = new Set(["done", "failed", "abandoned"]);

export default async function RunPage(
  { params }: { params: Promise<{ orgSlug: string; runId: string }> },
) {
  const { orgSlug, runId } = await params;
  const t = await getT();
  const supabase = await createClient();

  /*
    RLS decides whether this run is VISIBLE; the slug decides whose page it is.

    Both are needed and they answer different questions. RLS returns no row for
    a run the reader may not see. But a person can belong to several orgs, so a
    run they CAN see opens fine under another org's slug unless the two are
    compared — the page would render Acme's run under Globex's name.
    `slug-scope.ts` says why that is a 404 rather than a redirect.
  */
  const org = await orgFromSlug(supabase, orgSlug);

  const { data: run } = await supabase
    .from("runs")
    .select(
      "id, org_id, engine, workflow_row, prompt, status, current_function, segment_no, open_items, project_id, spend_usd, created_at, ended_at, wants_claude_md, output_name",
    )
    .eq("id", runId)
    .maybeSingle();

  if (!run) notFound();
  assertSameOrg(run.org_id as string, org.id);

  /*
    AND IT HAS TO BE A V2 RUN. 0069 gave `runs` the column that says which
    machine made it — until then the two were told apart by whether `run_gates`
    rows existed, which is ambiguous for a Factory run that has not opened gate
    1 yet. Without this check, `/factory/acme/v2/<a Factory run>` renders the
    eleven-station view over a run that has eight gates.
  */
  if (run.engine !== "v2") notFound();

  /*
    The org's rework ceiling and what this run has already used — CHAINS.md
    §6.4, "read at station entry, from the row's org". `canReworkAgain` is pure
    and lives in `v2-loop.ts`, so the same arithmetic drives the button here and
    the refusal in `sendBack` rather than two copies drifting apart.
  */
  const { data: reopenRows } = await supabase
    .from("run_events")
    .select("type, payload")
    .eq("run_id", runId)
    .eq("type", "gate.reopened");
  const { data: orgSetting } = await supabase
    .from("orgs").select("rework_laps").eq("id", org.id).maybeSingle();
  const laps = canReworkAgain(reopenRows ?? [], orgSetting?.rework_laps ?? null);

  const workflow = WORKFLOW_TYPES.find((w) => w.id === run.workflow_row);
  if (!workflow) notFound();

  const openItems = Array.isArray(run.open_items)
    ? (run.open_items as { id: string; text: string }[]).map((o) => o.text)
    : [];

  /*
    EVERY ARTIFACT, IN ONE QUERY, FOR BOTH BRANCHES.

    The notes are needed either way — a resumed run hands them to the next
    station, a finished one shows them. The deliverables and the archive are
    only read by the transcript, and one round trip that fetches a few extra
    rows beats two that each fetch some.
  */
  const { data: artifactRows } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key, byte_size, stage")
    .eq("run_id", runId)
    .order("filename");

  const artifacts = (artifactRows ?? []) as {
    filename: string; r2_key: string; byte_size: number; stage: number;
  }[];
  const noteRows = artifacts.filter((a) => a.filename.startsWith(STATION_NOTE_PREFIX));

  /*
    The notes, keyed by station. A missing one is not fatal — the station ran
    and was billed; there is simply less to show or hand on.

    `text/plain` rather than the file's own type: an R2 object carries no
    Content-Type unless one is signed in, and the default is application/xml.
  */
  const outputs: Record<number, string> = {};
  for (const n of noteRows) {
    const station = Number(n.filename.slice(STATION_NOTE_PREFIX.length, STATION_NOTE_PREFIX.length + 2));
    if (!Number.isFinite(station)) continue;
    const res = await fetch(downloadUrl(n.r2_key, n.filename, "text/plain"));
    if (res.ok) outputs[station] = await res.text();
  }

  // ------------------------------------------------------------ read-only
  if (TERMINAL.has(run.status as string)) {
    /*
      WHICH DECISIONS WERE ACTUALLY RECORDED.

      `run_events` rows of type `gate.opened` with `payload.decision_point` —
      what `recordDecision` writes. Read rather than assumed: a run that ended
      early has decisions it never reached, and drawing them all as taken would
      be the page inventing a human approval that never happened.
    */
    const { data: eventRows } = await supabase
      .from("run_events")
      .select("payload")
      .eq("run_id", runId)
      .eq("type", "gate.opened");

    const decided = new Set(
      (eventRows ?? [])
        .map((e) => (e.payload as { decision_point?: string } | null)?.decision_point)
        .filter((d): d is string => typeof d === "string"),
    );

    const stations: TranscriptStation[] = workflow.uses.map((n) => ({
      n,
      note: outputs[n] ?? null,
      decisions: workflow.decisions
        .filter((d) => functionNumber(d.at) === n)
        .map((d) => ({ id: d.id, recorded: decided.has(d.id) })),
    }));

    const archiveRow = artifacts.find((a) => a.stage === 7);
    const files = artifacts
      .filter((a) => a.stage !== 7 && !a.filename.startsWith(STATION_NOTE_PREFIX))
      .map((a) => ({
        filename: a.filename,
        bytes: Number(a.byte_size),
        url: downloadUrl(a.r2_key, a.filename, "text/plain; charset=utf-8"),
      }));

    return (
      <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
        <header className="mb-5">
          <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--stale)" }}>
            {t("factoryV2.transcript.eyebrow")}
          </div>
          <h1 className="text-2xl font-bold mt-1 leading-snug">{run.prompt as string}</h1>
        </header>

        <div
          className="text-xs px-3 py-2.5 rounded mb-6 leading-relaxed"
          style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
        >
          {t("factoryV2.notRun")}
        </div>

        <RunTranscript
          runId={runId}
          workflow={workflow}
          prompt={run.prompt as string}
          status={run.status as string}
          spend={Number(run.spend_usd ?? 0)}
          createdAt={run.created_at as string}
          endedAt={(run.ended_at as string | null) ?? null}
          openItems={openItems}
          stations={stations}
          files={files}
          archive={
            archiveRow
              ? {
                  filename: archiveRow.filename,
                  bytes: Number(archiveRow.byte_size),
                  url: downloadUrl(archiveRow.r2_key, archiveRow.filename, ARCHIVE_MEDIA_TYPE),
                }
              : null
          }
        />
      </div>
    );
  }

  // ---------------------------------------------------------------- resume
  const { data: projectRows } = await supabase.from("projects").select("id, name, status").order("name");
  const { data: aiRows } = await supabase
    .from("ai_settings").select("component_id, model_id").in("component_id", ["factory_v2"]);

  const resolved = resolveModel("factory_v2", aiRows?.[0]?.model_id ?? null);
  const component = COMPONENTS_BY_ID.get("factory_v2");
  const modelOptions = modelsFor("factory_v2")
    .filter((m) => m.readiness !== "not_ready" && !component?.heldModels?.[m.id])
    .map((m) => ({ id: m.id, label: m.label, isClaude: isClaudeModel(m) }));

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <p className="text-sm mb-4">
        <Link href="/factory-v2" className="underline">{t("factoryV2.backToStart")}</Link>
      </p>

      <header className="mb-5">
        <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
          {t("factoryV2.resuming")}
        </div>
        <h1 className="text-2xl font-bold mt-1 leading-snug">{run.prompt as string}</h1>
        <p className="k-muted text-sm mt-2">
          <Link href="/agents" className="underline">{t("factoryV2.viewAgents")}</Link>
        </p>
      </header>

      <div
        className="text-xs px-3 py-2.5 rounded mb-6 leading-relaxed"
        style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
      >
        {t("factoryV2.notRun")}
      </div>

      <FactoryV2
        projects={(projectRows ?? []).map((p) => ({
          id: p.id as string, name: p.name as string, status: p.status as string,
        }))}
        models={modelOptions}
        defaultModelId={resolved?.model.id ?? null}
        modelHoldReason={resolved?.readiness === "not_ready" ? (resolved.holdReason ?? null) : null}
        resume={{
          runId,
          workflowId: run.workflow_row as string,
          brief: run.prompt as string,
          projectId: run.project_id as string,
          station: Number(run.current_function ?? workflow.uses[0]),
          pass: Number(run.segment_no ?? 1),
          /*
            THE LAP COUNT COMES FROM THE DATABASE, and it used to come from
            nowhere. `FactoryV2` held it in `useState(0)` and rehydrated it from
            nothing, so a reload handed the run two fresh rework laps —
            indefinitely, on a control that multiplies spend. Counted here from
            `gate.reopened`, and `sendBack` refuses past the ceiling regardless
            of what this page renders.
          */
          lapsUsed: laps.used,
          lapsCeiling: laps.ceiling,
          openItems,
          outputs,
          spend: Number(run.spend_usd ?? 0),
          /* Read back off the row. It was chosen once, at Start, and Execute
             may not run until after the tab that chose it has gone. */
          wantsClaudeMd: Boolean(run.wants_claude_md),
          outputName: (run.output_name as string | null) ?? "",
        }}
      />
    </div>
  );
}
