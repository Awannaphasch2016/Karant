import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { downloadUrl } from "@/lib/factory/engine";
import { resolveModel } from "@/lib/ai/catalogue";
import { STATION_NOTE_PREFIX, workflowLabelKey, functionLabelKey, FUNCTION_IDS, WORKFLOW_TYPES, modelStations } from "@/lib/factory/v2-model";
import { buildStationViews, gapLabel } from "@/lib/workflow/station-view";
import { StationRows } from "@/app/(app)/factory/[orgSlug]/chains/[chainId]/StationRows";
import { buildThread, threadMeta, type ThreadRows } from "@/lib/workflow/thread";
import { loadProjectWorkflows, type WorkflowSummary } from "@/lib/workflow/attention";
import { runHref } from "@/lib/runs/href";
import { WorkflowRail } from "./WorkflowRail";
import { ConversationClient } from "./ConversationClient";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The one word the header answers with. `waiting` covers every live run on
 * purpose: nothing here advances on its own — a person presses, or it sits.
 */
type ThreadState = "waiting" | "finished" | "stopped";

const STATE_CHIP: Record<ThreadState, string> = {
  waiting: "k-chip-crit",
  finished: "k-chip-verify",
  stopped: "k-chip-stale",
};

const usd = (n: number) => `$${n.toFixed(2)}`;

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
      "id, org_id, project_id, engine, chain_id, workflow_row, prompt, status, current_function, segment_no, open_items, output_name, created_at, ended_at, spend_usd, budget_usd, pending_ask_id, orgs(slug)",
    )
    .eq("id", runId)
    .maybeSingle();
  if (!run || run.project_id !== id) notFound();

  const { data: project } = await supabase.from("projects").select("id, name").eq("id", id).maybeSingle();
  if (!project) notFound();

  const [events, asks, gates, artifacts, aiRows, usageRows] = await Promise.all([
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
    /*
      WHAT EACH STATION COST — #169's neighbour. This page drew the eleven
      stations as coloured dots and never read `usage_ledger` at all, so the
      only place a person could see a model, a cost or a station's own note was
      the chain page. Same rows, same builder, drawn inside the workflow.
    */
    supabase.from("usage_ledger").select("function_id, model, usd, units").eq("run_id", runId),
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

  /*
    THE STATION TABLE — what each station cost, which model answered, and the
    note it wrote. Built by the SAME function the chain page uses
    (`src/lib/workflow/station-view.ts`), so the four rules inside it — Execute
    billing per model call, corrected-vs-sent-back, what "ran" means, what a
    gap measures — cannot diverge between the two screens.

    A workflow is still DRAWN AS A WORKFLOW (CLAUDE.md): the conversation below
    is the page, and this is a detail panel under it. Nothing here turns the
    run into a chain — it is the same eleven stations the ribbon already draws
    as dots, with the numbers a person kept having to open the chain page to see.
  */
  const wfType = WORKFLOW_TYPES.find((w) => w.id === run.workflow_row);
  const stationViews = buildStationViews({
    workflow: wfType,
    modelStations: wfType ? modelStations(wfType) : [],
    reached: Number(run.current_function ?? 0),
    usage: (usageRows.data ?? []) as never,
    events: (events.data ?? []) as never,
    notes: (artifacts.data ?? []).filter((a) => a.filename.startsWith(STATION_NOTE_PREFIX)) as never,
    /* Decision chips belong to the chain's gate surface, not here — this panel
       reports what a station DID, and an empty set says exactly that rather
       than pretending no decision was ever opened. */
    opened: new Set<string>(),
    noteUrl: (key, filename) => downloadUrl(key, filename, "text/plain"),
    gapLabel: (a, b) => gapLabel(a, b, t),
  });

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

  /*
    #170: Verify's verdict, read back from the station's own audit event.
    It used to live only in one browser tab's React state — reload and the
    acceptance card silently dropped its Verify line, in front of exactly the
    person with the least context. The LAST verify `segment.done` carrying a
    `blocking` count wins (a later pass supersedes an earlier one); a run
    whose events carry none stays null, and the client says ABSENT — absent
    and clean are different facts.
  */
  const verifyNo = FUNCTION_IDS.indexOf("verify") + 1;
  const persistedVerify = (() => {
    for (let i = rows.events.length - 1; i >= 0; i--) {
      const e = rows.events[i];
      const pl = e.payload as { blocking?: number; checked?: boolean } | null;
      if (e.type === "segment.done" && Number(e.function_id) === verifyNo && typeof pl?.blocking === "number") {
        return { blocking: pl.blocking, checked: pl.checked, text: notes[verifyNo] ?? "" };
      }
    }
    return null;
  })();

  /*
    NO PRESIGNED LINKS ARE MINTED HERE ANY MORE. They were signed while this
    page rendered, live fifteen minutes, and a finished run never re-renders —
    so every Download on a page left open failed. The row asks for its own link
    when somebody presses it (`artifactUrl`, the same move `stationNoteUrl`
    made for station notes).
  */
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
  const stepName = (n: number) => t(functionLabelKey(FUNCTION_IDS[n - 1] ?? String(n)));
  /* `run.status` is the row's own word; an unlisted one reads as stopped rather
     than inventing a state for it. */
  const state: ThreadState = !meta.terminal ? "waiting" : run.status === "done" ? "finished" : "stopped";

  /*
    NO `min-h-full` ON THE ROOT, AND THAT ONE CLASS IS WHY THE SIDEBAR STOPPED
    SHORT OF THE BOTTOM.

    `<main>` is a stretched flex item of the app shell ((app)/layout.tsx), so its
    height is definite. `min-height: 100%` of that, PLUS the Get-started panel
    that renders above this page inside the same `<main>`, made the document
    exactly the panel's height (~47px) taller than the shell. The sidebar is
    `sticky` and clamped to the shell, so at the end of the scroll it sat that
    far above the bottom of the window with page colour under it — reported as
    "the bottom is broken", and visible only because that column is dark.
  */
  return (
    <div className="flex flex-col md:flex-row">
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
          {/*
            THE NAME A PERSON TYPED IS THE TITLE. It was second, in a mono face,
            after the line's own name — so every workflow on a project opened
            with the same four words and the one that differed was the small
            grey one. The line, the step and the state sit under it, in the
            order a person asks for them: what is this, where has it got to,
            and is it waiting for me.
          */}
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <h1 className="text-lg font-bold leading-snug break-words">
                {run.output_name ?? t("thread.header.untitled")}
              </h1>
              <p className="k-muted text-sm mt-0.5">
                {lineLabel}
                {meta.machine === "software" && (
                  <>
                    {" · "}
                    <span className="k-tabular">
                      {meta.stationIndex !== null
                        ? t("thread.header.stepOf", { n: meta.stationIndex, m: meta.total })
                        : t("thread.header.stepUnknown")}
                    </span>
                    {meta.station !== null && `: ${stepName(meta.station)}`}
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <span className={`k-chip ${STATE_CHIP[state]}`}>{t(`thread.state.${state}`)}</span>
              {/*
                SPEND AGAINST ITS CEILING, not spend alone. The run has a fuse:
                at `budget_usd` the next paid step is refused, and until now the
                only way to learn the ceiling existed was to hit it and read the
                refusal. A number with nothing to compare it to says nothing
                about how much room is left.
              */}
              {Number(run.spend_usd ?? 0) > 0 && (
                <span className="k-muted text-xs k-tabular">
                  {Number(run.budget_usd ?? 0) > 0
                    ? t("thread.header.spendOf", { usd: usd(Number(run.spend_usd)), budget: usd(Number(run.budget_usd)) })
                    : t("thread.header.spend", { usd: usd(Number(run.spend_usd)) })}
                </span>
              )}
            </div>
          </div>

          {meta.machine === "software" && meta.uses.length > 0 && (
            <div className="flex items-center gap-3 flex-wrap mt-2.5">
              {/* One dot per step of THIS line, in order: done, the one it is
                  on, and the ones ahead. A person can see how far in they are
                  without counting, and each dot names its own step. */}
              <div className="flex items-center gap-1" role="img" aria-label={t("thread.header.progressAria")}>
                {meta.uses.map((s) => {
                  const here = meta.station !== null && s === meta.station;
                  const past = meta.station !== null && s < meta.station;
                  return (
                    <span
                      key={s}
                      title={stepName(s)}
                      className={`k-dot ${here ? "k-dot-current" : past ? "k-dot-done" : "k-dot-off"}`}
                    />
                  );
                })}
              </div>
              {/*
                The full step walker — test matrix, build panel — is not ported
                into the thread yet, so it stays reachable from here.

                THE CANONICAL ADDRESS, not `/factory-v2/<runId>`. That URL is a
                redirector: it re-reads the row to find the org slug and the
                chain, then bounces. Every click paid for a round trip the row
                in hand already answers, and the URL a person copied out of the
                address bar was the legacy shape — the same complaint
                `/agents/[runId]` records against itself. `runHref` is the one
                rule for where a run lives.
              */}
              <Link href={runHref(run)} className="k-btn-ghost text-xs px-2.5 py-1.5">
                {t("thread.header.stepView")}
              </Link>
            </div>
          )}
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
            notes={notes}
            persistedVerify={persistedVerify}
          />
        )}

        {/*
          THE STATION DETAIL, UNDER the conversation — #169's neighbour.

          Deliberately BELOW and collapsed by default: CLAUDE.md records that a
          single workflow is a chain of one underneath and must be "drawn as a
          workflow, never as a chain". The conversation stays the page. This is
          the same eleven stations the ribbon above already draws as dots, with
          the model, the cost and the note a person otherwise had to open the
          chain page to read.

          `actionable={false}`: opening a gate is a CHAIN action and belongs to
          the chain surface. Offering the button here would be a second door
          into the same decision, and a station that reports a control it
          cannot honour is worse than one that offers none.
        */}
        {stationViews.some((v) => v.inLine) && (
          <details className="k-card mt-4 p-4">
            <summary className="text-sm font-semibold cursor-pointer">
              {t("thread.stations.heading")}
            </summary>
            <div className="mt-3">
              <StationRows
                runId={runId}
                actionable={false}
                chainId={(run.chain_id as string | null) ?? ""}
                chainStatus={run.status as string}
                executeStation={null}
                stations={stationViews}
              />
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
