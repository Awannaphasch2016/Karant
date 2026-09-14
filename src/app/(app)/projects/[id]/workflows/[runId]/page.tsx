import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { downloadUrl } from "@/lib/factory/engine";
import { ARCHIVE_MEDIA_TYPE } from "@/lib/factory/formats";
import { resolveModel } from "@/lib/ai/catalogue";
import { STATION_NOTE_PREFIX, workflowLabelKey } from "@/lib/factory/v2-model";
import { buildThread, threadMeta, type ThreadRows } from "@/lib/workflow/thread";
import { loadProjectWorkflows, type WorkflowSummary } from "@/lib/workflow/attention";
import { runHref } from "@/lib/runs/href";
import { WorkflowRail } from "./WorkflowRail";
import { ConversationClient } from "./ConversationClient";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One workflow, as a conversation — `/projects/[id]/workflows/[runId]`.
 *
 * -----------------------------------------------------------------------------
 * THE THREAD IS REBUILT FROM PERSISTED ROWS ON EVERY LOAD
 * -----------------------------------------------------------------------------
 *
 * `runs` + `run_events` + `asks` + `run_gates` + `workflow_artifacts`, read as
 * the signed-in user — RLS decides what is visible, and a run this person may
 * not see returns no row and 404s. The station notes are read back from R2
 * the same way `/factory-v2/[runId]` reads them. `buildThread` is pure and is
 * the thing `npm run thread-checks` exercises; this page only gathers.
 *
 * The run must belong to the project in the URL. A run reachable under a
 * different project's path would let a link claim the wrong parent, so a
 * mismatch is a 404 rather than a redirect.
 *
 * -----------------------------------------------------------------------------
 * THE DOCUMENTS MACHINE IS A CARD, NOT A THREAD — FOR NOW
 * -----------------------------------------------------------------------------
 *
 * A run with a `run_gates` row is the Factory's (eight gates, opened by a
 * person). Its gates are not rendered as turns in this version; the page
 * renders a short card linking to `/factory/[orgSlug]/[runId]`, which already
 * draws them. The org slug is read from `orgs` through RLS, and the card says
 * so when it cannot be read rather than guessing a path.
 */
export default async function WorkflowConversationPage({
  params,
}: {
  params: Promise<{ id: string; runId: string }>;
}) {
  const { id, runId } = await params;
  if (!UUID.test(id) || !UUID.test(runId)) notFound();

  const t = await getT();
  const supabase = await createClient();

  const { data: run } = await supabase
    .from("runs")
    /* `chain_id` and `orgs(slug)` are here for `runHref` — the station-view
       link below needs the run's canonical address, and both columns are what
       decides it. One literal, never a concatenation: supabase-js parses this
       string in the TYPE system and cannot follow a `+`. */
    .select(
      "id, org_id, project_id, engine, chain_id, workflow_row, prompt, status, current_function, segment_no, open_items, output_name, created_at, ended_at, spend_usd, pending_ask_id, orgs(slug)",
    )
    .eq("id", runId)
    .maybeSingle();
  if (!run || run.project_id !== id) notFound();

  const { data: project } = await supabase.from("projects").select("id, name").eq("id", id).maybeSingle();
  if (!project) notFound();

  const [events, asks, gates, artifacts, aiRows] = await Promise.all([
    supabase.from("run_events").select("id, type, ts, function_id, payload").eq("run_id", runId).order("ts").order("id"),
    supabase
      .from("asks")
      .select("id, headline, reason, decision_point, options, recommended_option_id, state, answer, answered_at, created_at")
      .eq("run_id", runId)
      .order("created_at"),
    supabase.from("run_gates").select("stage, opened_at").eq("run_id", runId).order("opened_at"),
    supabase
      .from("workflow_artifacts")
      .select("id, filename, r2_key, byte_size, stage, media_type, created_at")
      .eq("run_id", runId)
      .order("created_at"),
    supabase.from("ai_settings").select("component_id, model_id").in("component_id", ["factory_v2"]),
  ]);

  /*
    The notes, read back from storage and keyed by station. A missing one is not
    fatal — the station ran and was billed; there is simply less to show.
    `text/plain` because an R2 object carries no Content-Type unless one is
    signed in, and the default is application/xml.
  */
  const notes: Record<number, string> = {};
  for (const a of artifacts.data ?? []) {
    if (!a.filename.startsWith(STATION_NOTE_PREFIX)) continue;
    const station = Number(a.filename.slice(STATION_NOTE_PREFIX.length, STATION_NOTE_PREFIX.length + 2));
    if (!Number.isFinite(station)) continue;
    const res = await fetch(downloadUrl(a.r2_key, a.filename, "text/plain"));
    if (res.ok) notes[station] = await res.text();
  }

  const rows: ThreadRows = {
    run: {
      id: run.id,
      engine: run.engine,
      workflow_row: run.workflow_row,
      prompt: run.prompt,
      status: run.status,
      current_function: run.current_function,
      output_name: run.output_name,
      created_at: run.created_at,
      ended_at: run.ended_at,
      spend_usd: Number(run.spend_usd ?? 0),
      open_items: run.open_items,
      pending_ask_id: run.pending_ask_id,
    },
    events: (events.data ?? []).map((e) => ({ id: Number(e.id), type: e.type, ts: e.ts, function_id: e.function_id, payload: e.payload })),
    asks: asks.data ?? [],
    gates: gates.data ?? [],
    artifacts: (artifacts.data ?? []).map((a) => ({
      id: a.id, filename: a.filename, byte_size: Number(a.byte_size), stage: a.stage, media_type: a.media_type, created_at: a.created_at,
    })),
    notes,
  };

  const turns = buildThread(rows);
  const meta = threadMeta(rows);

  /* Signed GETs, one per non-note artifact. The archive is served as a zip;
     everything else as text, which is what a deliverable is. */
  const downloads: Record<string, string> = {};
  for (const a of artifacts.data ?? []) {
    if (a.filename.startsWith(STATION_NOTE_PREFIX)) continue;
    downloads[a.id] = downloadUrl(a.r2_key, a.filename, a.stage === 7 ? ARCHIVE_MEDIA_TYPE : "text/plain; charset=utf-8");
  }

  /* The rail. `loadProjectWorkflows` THROWS on a PostgREST error (its header
     says why); the rail then renders empty and the thread still renders. */
  let workflows: WorkflowSummary[] = [];
  try {
    workflows = await loadProjectWorkflows(supabase, id);
  } catch (err) {
    console.error("workflow rail:", err instanceof Error ? err.message : String(err));
  }

  const pendingAskOpen =
    run.pending_ask_id !== null && (asks.data ?? []).some((a) => a.id === run.pending_ask_id && a.state === "open");

  const resolved = resolveModel("factory_v2", aiRows.data?.[0]?.model_id ?? null);
  const modelId = resolved?.readiness === "not_ready" ? null : (resolved?.model.id ?? null);

  const lineLabel = run.workflow_row ? t(workflowLabelKey(run.workflow_row)) : (run.workflow_row ?? "");

  return (
    <div className="flex flex-col md:flex-row min-h-full">
      <WorkflowRail projectId={id} projectName={project.name} workflows={workflows} currentRunId={runId} />

      <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5">
        <header className="mb-4 pb-3 border-b" style={{ borderColor: "var(--line)" }}>
          {/* The hierarchy trail (#91): Projects › project › this workflow.
              The project link lived inside the <h1> before; it moved into the
              trail so this page and the workspace draw ancestry the same way,
              and the title is left to name the work itself. */}
          <Breadcrumbs
            ariaLabel={t("workspace.breadcrumbAria")}
            className="mb-1"
            items={[
              { href: "/projects", label: t("nav.projects") },
              { href: `/projects/${id}`, label: project.name },
              { label: lineLabel },
            ]}
          />
          <div className="flex items-baseline justify-between gap-3 flex-wrap">
            <h1 className="text-base font-bold leading-snug">
              {lineLabel}
              <span className="k-muted"> · </span>
              <span className="k-mono text-sm">{run.output_name ?? t("thread.header.untitled")}</span>
            </h1>
            {meta.machine === "software" && (
              <span className="k-mono text-xs k-muted k-tabular">
                {meta.stationIndex !== null
                  ? t("thread.header.stationOf", { n: meta.stationIndex, m: meta.total })
                  : t("thread.header.stationUnknown")}
              </span>
            )}
            {meta.machine === "software" && (
              /* The full station walker — test matrix, build panel — is not
                 ported into the thread yet, so it stays reachable from here.

                 THE CANONICAL ADDRESS, not `/factory-v2/<runId>`. That URL is a
                 redirector: it re-reads the row to find the org slug and the
                 chain, then bounces. Every click paid for a round trip the row
                 in hand already answers, and the URL a person copied out of the
                 address bar was the legacy shape — the same complaint
                 `/agents/[runId]` records against itself. `runHref` is the one
                 rule for where a run lives. */
              <Link href={runHref(run)} className="k-mono text-xs k-muted hover:underline">
                {t("thread.header.stationView")}
              </Link>
            )}
          </div>
          <div className="k-mono text-[10px] tracking-wider uppercase mt-1" style={{ color: "var(--stale)" }}>
            {t(meta.machine === "software" ? "thread.eyebrow.software" : "thread.eyebrow.documents")}
          </div>
        </header>

        {meta.machine === "documents" ? (
          <section className="k-card p-4 max-w-2xl">
            <p className="text-sm">{t("thread.documents.title")}</p>
            <p className="text-xs k-muted mt-1">{t("thread.documents.retired")}</p>
          </section>
        ) : (
          <ConversationClient
            projectId={id}
            runId={runId}
            workflowId={run.workflow_row ?? ""}
            brief={run.prompt}
            status={run.status}
            live={meta.live}
            terminal={meta.terminal}
            station={meta.station}
            uses={meta.uses}
            pendingDecision={meta.pendingDecision}
            pendingAskOpen={pendingAskOpen}
            openItems={meta.openItems}
            segmentNo={Number(run.segment_no ?? 1)}
            spend={Number(run.spend_usd ?? 0)}
            modelId={modelId}
            turns={turns}
            downloads={downloads}
            notes={notes}
          />
        )}
      </div>
    </div>
  );
}
