import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { downloadUrl } from "@/lib/factory/engine";
import { StopButton } from "../StopButton";
import { STATION_LABEL_KEYS } from "@/lib/factory/config";
import { runHref } from "@/lib/runs/href";

export const dynamic = "force-dynamic";


/**
 * One run, in full.
 *
 * ---------------------------------------------------------------------------
 * NO CLEARANCE CHECK, AND NO ORG FILTER
 * ---------------------------------------------------------------------------
 *
 * `runs`' SELECT policy is `project_id = any(visible_project_ids())`, so a run
 * this person may not see returns no row and this page 404s. Adding an `org_id`
 * test here would be a second copy of a rule the database already owns — and
 * the copy is the one that drifts. Build the page as though the route check did
 * not exist, because it does not.
 *
 * ---------------------------------------------------------------------------
 * THE EVENT LOG IS THE POINT
 * ---------------------------------------------------------------------------
 *
 * `run_events` is what "what did this agent actually do" resolves to. It held
 * ZERO ROWS database-wide from 0001 until 0051, because the table had a SELECT
 * policy and an agent cage and no INSERT policy — every event ever written was
 * discarded, silently, while an audit trail was the whole justification. This
 * page is where that repair becomes visible.
 */
export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const t = await getT();
  const supabase = await createClient();

  const { data: run } = await supabase
    .from("runs")
    /* One literal, not a concatenation. supabase-js parses the select string
       in the TYPE system to shape the result, and it cannot follow a `+` — the
       row comes back as GenericStringError and every field access fails. */
    .select("id, mode, engine, chain_id, workflow_row, prompt, status, current_function, spend_usd, budget_usd, created_at, ended_at, orgs(slug), projects(name, clients(name))")
    .eq("id", runId)
    .maybeSingle();

  if (!run) notFound();

  const [{ data: events }, { data: artifacts }] = await Promise.all([
    supabase
      .from("run_events")
      .select("id, ts, type, function_id, payload")
      .eq("run_id", runId)
      .order("id", { ascending: true })
      .limit(200),
    supabase
      .from("workflow_artifacts")
      .select("filename, media_type, byte_size, r2_key, stage, created_at")
      .eq("run_id", runId)
      .order("stage")
      .order("filename"),
  ]);

  const spent = Number(run.spend_usd ?? 0);
  const budget = Number(run.budget_usd ?? 0);

  /*
    WHERE "RESUME" GOES, AND WHEN THERE IS NOWHERE TO GO.

    This built the URL inline and sent every non-chained run to
    `/factory/<slug>/v2/<id>` — a page that `notFound()`s anything whose
    `engine` is not `v2` (0069). `runs.engine` still DEFAULTS to `'factory'`, so
    that was a live 404 offered as a button, on a run somebody opened precisely
    because it was stuck. The no-slug fallback went to `/factory-v2/<id>`, which
    404s on a missing slug for the same reason.

    `runHref` is the one rule for a run's address, and it answers `/agents/<id>`
    — THIS page — when there is no station view to open. A button that navigates
    to the screen you are already on is a lie of a different kind, so it is not
    rendered at all in that case: the run is live, and the truthful statement is
    that this product has no walker for it.
  */
  const resumeHref = runHref({
    id: run.id as string,
    chain_id: run.chain_id as string | null,
    engine: run.engine as string | null,
    orgs: run.orgs as { slug: string } | null,
  });
  const canResume =
    ["queued", "running", "blocked_ask"].includes(run.status as string) &&
    resumeHref !== `/agents/${runId}`;
  const project = run.projects as unknown as { name: string; clients: { name: string } | null } | null;

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <p className="text-sm mb-4">
        <Link href="/agents" className="underline">{t("agents.backToList")}</Link>
      </p>

      <header className="mb-5">
        <div className="flex items-center gap-2 flex-wrap mb-2">
          <span className="k-chip k-chip-quiet">{run.status as string}</span>
          {run.workflow_row && (
            <span className="k-chip k-chip-quiet">{(run.workflow_row as string).replace(/_/g, " ")}</span>
          )}
          <span className="k-muted text-xs">
            {project?.clients?.name} · {project?.name}
          </span>
          <span className="ml-auto flex items-center gap-2">
            {/*
              THE WAY BACK IN.

              A live run was visible here and reachable from nowhere: the
              workflow screen always started a new one, so a run left mid-flight
              stayed `running` for ever. This link is the fix, and it is only
              offered while the run is actually live — a finished run has
              nothing to resume and the button would be a lie.
            */}
            {/* The canonical address rather than the redirecting one. Every other
                list on this product now hands out the real URL; a detail page that
                still emits the legacy shape is the one people copy. */}
            {canResume && (
              <Link href={resumeHref} className="k-btn text-xs px-3 py-1.5">
                {t("factoryV2.resumeRun")}
              </Link>
            )}
            <StopButton runId={runId} status={run.status as string} />
          </span>
        </div>
        <h1 className="text-xl font-bold leading-snug">{run.prompt as string}</h1>
      </header>

      <section className="k-card p-4 mb-5">
        <div className="grid gap-3 sm:grid-cols-4 text-sm">
          <div>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted">{t("agents.detail.station")}</div>
            <div className="font-semibold mt-0.5">
              {run.current_function
                ? `${run.current_function}. ${t(STATION_LABEL_KEYS[(run.current_function as number) - 1])}`
                : t("agents.notStarted")}
            </div>
          </div>
          <div>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted">{t("agents.detail.spend")}</div>
            <div className="font-semibold mt-0.5 k-tabular">
              ${spent.toFixed(4)} <span className="k-muted">/ ${budget.toFixed(2)}</span>
            </div>
          </div>
          <div>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted">{t("agents.detail.started")}</div>
            <div className="mt-0.5 k-tabular text-xs">
              {new Date(run.created_at as string).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
            </div>
          </div>
          <div>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted">{t("agents.detail.ended")}</div>
            <div className="mt-0.5 k-tabular text-xs">
              {run.ended_at
                ? new Date(run.ended_at as string).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })
                : "—"}
            </div>
          </div>
        </div>
      </section>

      {/* --- artifacts ------------------------------------------------------ */}
      <section className="mb-6">
        <h2 className="text-sm font-bold mb-2">{t("agents.detail.artifacts")}</h2>
        {!artifacts?.length ? (
          <p className="k-card p-4 text-sm k-muted max-w-2xl">{t("agents.detail.noArtifacts")}</p>
        ) : (
          <div className="k-card k-scroll-x">
            <table className="w-full text-sm min-w-[30rem]">
              <tbody>
                {artifacts.map((a) => (
                  <tr key={a.r2_key as string} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="px-4 py-2.5 k-mono text-xs">{a.filename as string}</td>
                    <td className="px-4 py-2.5 k-muted text-xs k-tabular">
                      {(Number(a.byte_size) / 1024).toFixed(1)} KB
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {/* Signed on the server, short-lived. A key is not a
                          capability; the URL is, and it expires. */}
                      <a
                        href={downloadUrl(a.r2_key as string, a.filename as string, a.media_type as string)}
                        className="underline text-xs"
                      >
                        {t("agents.detail.download")}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* --- the event log -------------------------------------------------- */}
      <section>
        <h2 className="text-sm font-bold mb-2">{t("agents.detail.events")}</h2>
        {!events?.length ? (
          <p className="k-card p-4 text-sm k-muted max-w-2xl">{t("agents.detail.noEvents")}</p>
        ) : (
          <ol className="space-y-1.5">
            {events.map((e) => {
              const payload = (e.payload ?? {}) as Record<string, unknown>;
              const detail = payload.decision_point ?? payload.chars ?? null;
              return (
                <li key={String(e.id)} className="k-card px-3.5 py-2 flex items-center gap-3 flex-wrap text-[13px]">
                  <span className="k-mono text-[11px] k-muted k-tabular">
                    {new Date(e.ts as string).toLocaleTimeString("en-GB")}
                  </span>
                  {e.function_id != null && (
                    <span className="k-chip k-chip-quiet">{String(e.function_id)}</span>
                  )}
                  {/* RAW, never a guessed label. An unlisted event type is a
                      schema change, and inventing wording for it hides that. */}
                  <span className="k-mono text-xs">{e.type as string}</span>
                  {detail != null && <span className="k-muted text-xs">{String(detail)}</span>}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
