import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getT, type Translate } from "@/lib/i18n/dictionary";
import { AI_DRAFT_BANNER_MANY } from "@/lib/ai/draft-banner";
import {
  WORKFLOW_ROWS, LIVE_STATES, GATE_COUNT,
  rowLabelKey, gateLabelKey, isKnownRow, currentGate,
} from "@/lib/factory/config";
import { canOpenGate } from "@/lib/auth/clearance";
import { StartRunForm } from "./StartRunForm";

export const dynamic = "force-dynamic";

/** How many finished runs the floor shows. Live work is never truncated. */
const FINISHED_SHOWN = 15;

/** `runs.status` values that are not on the floor. Chip colour per state. */
const FINISHED_CHIP: Record<string, string> = {
  done: "k-chip-verify",
  failed: "k-chip-crit",
  abandoned: "k-chip-quiet",
};

/**
 * One organisation's factory floor.
 *
 * ---------------------------------------------------------------------------
 * THE BAND IS NOT ALLOWED TO LIE
 * ---------------------------------------------------------------------------
 *
 * Nothing here runs unattended. There is no daemon on Vercel and no cron; a
 * person pressing Continue is the engine. So green means "a run is open and
 * waiting on someone", never "work is happening right now" — and there is no
 * spinner, no "agent thinking…", and no elapsed-time counter ticking between
 * presses. Animating as though something were happening is the same class of
 * dishonesty as an expired token returning no rows, and this product's whole
 * claim is that it does not do that.
 *
 * This page also does not auto-refresh, for the same reason. `/agents` polls
 * every 3 s because an agent segment genuinely progresses on its own; a floor
 * changes when a human acts, and a page that re-fetches itself implies otherwise.
 *
 * ---------------------------------------------------------------------------
 * PERMISSIONS COME FROM THE MEMBERSHIP FOR *THIS* ORG
 * ---------------------------------------------------------------------------
 *
 * Not from `getCurrentOrg().current`, which is the cookie's org and may be a
 * different one — you can look at another floor without switching to it. A
 * person can be owner of one org and junior of another, so reading
 * `can_see_costs` off the wrong row would show one org's costs under another
 * org's name.
 *
 * It is a courtesy either way. RLS returns nothing for a run this person cannot
 * see, with or without the check.
 */

type RunRow = {
  id: string;
  status: string;
  workflow_row: string | null;
  prompt: string;
  project_id: string;
  spend_usd: number | string | null;
  budget_usd: number | string | null;
  projects: { name: string | null } | null;
};

/** Mapped field by field, never cast. `retrieve.ts` shipped `as X[]` over a
 *  row shape the function never returned, and nothing said so for months. */
function toRun(raw: unknown): RunRow {
  const r = raw as Record<string, unknown>;
  const project = r.projects as { name?: unknown } | null | undefined;
  return {
    id: String(r.id),
    status: String(r.status),
    workflow_row: typeof r.workflow_row === "string" ? r.workflow_row : null,
    prompt: typeof r.prompt === "string" ? r.prompt : "",
    project_id: String(r.project_id),
    spend_usd: (r.spend_usd as number | string | null) ?? 0,
    budget_usd: (r.budget_usd as number | string | null) ?? 0,
    projects: project ? { name: typeof project.name === "string" ? project.name : null } : null,
  };
}

function Money({ value }: { value: number }) {
  return <span className="k-mono text-xs k-tabular">${value.toFixed(4)}</span>;
}

function GateChip({ stage, t }: { stage: number; t: Translate }) {
  return (
    <span className="k-chip k-chip-quiet k-tabular">
      {t("factory.gate.position", { stage: String(stage), total: String(GATE_COUNT) })}
      {" · "}
      {t(gateLabelKey(stage))}
    </span>
  );
}

export default async function FactoryFloorPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const supabase = await createClient();
  const t = await getT();
  const { memberships } = await getCurrentOrg();

  /*
    `orgs` is readable only by members, so an org this person does not belong to
    returns nothing and renders a 404 — the same answer a slug that matches
    nothing gives. Membership is not disclosed by the difference.
  */
  const { data: org } = await supabase
    .from("orgs")
    .select("id, slug, name")
    .eq("slug", orgSlug)
    .maybeSingle();
  if (!org) notFound();

  const me = memberships.find((m) => m.org_id === org.id);
  if (!me) notFound();

  const [{ data: rawRuns }, { data: sw }, { data: projects }, { data: rawFinished }] = await Promise.all([
    supabase
      .from("runs")
      .select(
        "id, status, workflow_row, prompt, project_id, spend_usd, budget_usd, projects(name)",
      )
      .eq("org_id", org.id)
      .in("status", [...LIVE_STATES])
      .order("last_event_at", { ascending: false }),
    supabase
      .from("factory_switch")
      .select("is_open, note")
      .eq("org_id", org.id)
      .maybeSingle(),
    supabase.from("projects").select("id, name").eq("org_id", org.id).order("name"),
    /*
      HISTORY. A run that finishes leaves the floor, and until now it left the
      product — the page showed only LIVE_STATES, so the thing you had just
      spent money on vanished the moment you closed its last gate. Its artifacts
      are still in R2 and its gate log is still append-only; the only thing
      missing was a way back to them.

      Capped, and the cap is visible below rather than silent. `/agents` made
      the same judgement at 15: live work is never truncated, finished work is.
    */
    supabase
      .from("runs")
      .select("id, status, workflow_row, prompt, project_id, spend_usd, budget_usd, ended_at, projects(name)")
      .eq("org_id", org.id)
      .not("status", "in", `(${LIVE_STATES.join(",")})`)
      .order("ended_at", { ascending: false, nullsFirst: false })
      .limit(FINISHED_SHOWN + 1),
  ]);

  const runs = (rawRuns ?? []).map(toRun);
  const allFinished = (rawFinished ?? []).map(toRun);
  const finished = allFinished.slice(0, FINISHED_SHOWN);
  const moreFinished = allFinished.length > FINISHED_SHOWN;

  /*
    The gate log, newest first. `run_gates` is append-only with no unique key on
    (run_id, stage) — a failed Validate sends a run back to gate 3 — so the
    current gate is the LATEST row and never max(stage). Reduced here rather
    than in SQL because PostgREST has no first-per-group, and a floor holds few
    enough runs that one ordered fetch is cheaper than a view.
  */
  const gateByRun = new Map<string, number>();
  const withGates = [...runs, ...allFinished];
  if (withGates.length) {
    const { data: gates } = await supabase
      .from("run_gates")
      .select("run_id, stage")
      .in("run_id", withGates.map((r) => r.id))
      .order("id", { ascending: false });
    for (const g of gates ?? []) {
      const runId = g.run_id as string;
      if (!gateByRun.has(runId)) gateByRun.set(runId, Number(g.stage));
    }
  }
  const gateOf = (runId: string) =>
    currentGate(gateByRun.has(runId) ? [{ stage: gateByRun.get(runId)! }] : []);

  const isOpen = sw?.is_open !== false;
  /*
    "Waiting on you" means a JUDGEMENT is due, not merely that a press is.
    Everything on this floor waits for a person — nothing advances on its own —
    so counting live runs would make the two metrics the same number and the
    label a lie. Gates 2, 3 and 5 are the ones FACTORY.md's table gives a "what
    the human decides" column: is that what you meant, answer the open
    questions, accept or send it back. 4, 6 and 7 are mechanical.
  */
  const DECISION_GATES = new Set([2, 3, 5]);
  const waiting = runs.filter((r) => DECISION_GATES.has(gateOf(r.id)));
  const spend = runs.reduce((n, r) => n + Number(r.spend_usd ?? 0), 0);

  /* Grouped by PROJECT, not counted as projects. `runs.project_id` is
     many-to-one: a project holds many runs, and counting projects is wrong the
     first week somebody starts a second one. */
  const byProject = new Map<string, { name: string; runs: RunRow[] }>();
  for (const r of runs) {
    const entry = byProject.get(r.project_id) ?? {
      name: r.projects?.name ?? t("factory.unnamedProject"),
      runs: [],
    };
    entry.runs.push(r);
    byProject.set(r.project_id, entry);
  }

  const band = !isOpen
    ? { bg: "var(--crit-bg)", fg: "var(--crit)", text: t("factory.band.closed") }
    : runs.length
      ? { bg: "var(--verify-bg)", fg: "var(--verify)", text: t("factory.band.open", { count: String(runs.length) }) }
      : { bg: "var(--stale-bg)", fg: "var(--stale)", text: t("factory.band.idle") };

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-4xl mx-auto w-full">
      <header className="mb-4">
        <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
          {org.name}
        </div>
        <h1 className="text-2xl font-bold mt-1">{t("factory.title")}</h1>
      </header>

      {/* The band. Green says a run is waiting on a person — never that a
          machine is busy, because between presses nothing is. */}
      <div
        className="flex items-center gap-2.5 rounded px-3.5 py-2.5 mb-4 flex-wrap"
        style={{ background: band.bg }}
        role="status"
      >
        <span className="k-dot" style={{ background: band.fg }} aria-hidden="true" />
        <span className="text-[13px]" style={{ color: band.fg }}>{band.text}</span>
        {waiting.length > 0 && isOpen && (
          <span className="text-[13px] ml-auto" style={{ color: band.fg }}>
            {t("factory.waitingOnYou", { count: String(waiting.length) })}
          </span>
        )}
      </div>

      {!isOpen && sw?.note && (
        <p className="k-muted text-sm mb-4 leading-relaxed">{sw.note}</p>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
        <div className="k-card p-3.5">
          <div className="k-muted text-xs mb-1">{t("factory.metric.onFloor")}</div>
          <div className="text-xl font-semibold k-tabular">{runs.length}</div>
        </div>
        <div className="k-card p-3.5">
          <div className="k-muted text-xs mb-1">{t("factory.metric.waiting")}</div>
          <div className="text-xl font-semibold k-tabular" style={{ color: waiting.length ? "var(--stale)" : undefined }}>
            {waiting.length}
          </div>
        </div>
        {/* Org-wide cost is manager and above — `can_see_costs` is role_rank >= 30.
            Per-run spend below is not gated, matching what /agents already shows. */}
        {me.can_see_costs && (
          <div className="k-card p-3.5">
            <div className="k-muted text-xs mb-1">{t("factory.metric.spend")}</div>
            <div className="text-xl font-semibold k-tabular">${spend.toFixed(4)}</div>
          </div>
        )}
      </div>

      <div className="mb-6">
        <StartRunForm
          projects={(projects ?? []).map((p) => ({ id: p.id as string, name: p.name as string }))}
          disabled={!isOpen || !canOpenGate(me.clearance)}
          orgSlug={org.slug as string}
        />
      </div>

      {runs.length === 0 ? (
        <p className="k-muted text-sm leading-relaxed">{t("factory.noRuns")}</p>
      ) : (
        <>
          <h2 className="k-mono text-[11px] tracking-wider uppercase k-muted mb-2">
            {t("factory.section.byProject")}
          </h2>
          <div className="flex flex-col gap-4 mb-8">
            {[...byProject.entries()].map(([projectId, group]) => (
              <section key={projectId}>
                <div className="flex items-baseline gap-2 mb-1.5">
                  <Link href={`/projects/${projectId}`} className="text-sm font-semibold underline-offset-2 hover:underline">
                    {group.name}
                  </Link>
                  <span className="k-muted text-[11px] k-tabular">
                    {t("factory.runCount", { count: String(group.runs.length) })}
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  {group.runs.map((r) => (
                    <Link key={r.id} href={`/factory/${org.slug}/runs/${r.id}`} className="k-card p-3.5 block">
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <GateChip stage={gateOf(r.id)} t={t} />
                        {/* Unlisted values print RAW. A new workflow_row is a
                            schema change, and guessing wording would hide it. */}
                        {r.workflow_row && (
                          <span className="k-chip k-chip-quiet">
                            {isKnownRow(r.workflow_row)
                              ? t(rowLabelKey(r.workflow_row))
                              : r.workflow_row}
                          </span>
                        )}
                        {DECISION_GATES.has(gateOf(r.id)) && (
                          <span className="k-chip k-chip-stale">{t("factory.needsYou")}</span>
                        )}
                        <span className="ml-auto k-muted">
                          <Money value={Number(r.spend_usd ?? 0)} />
                          <span className="k-mono text-xs k-tabular"> / ${Number(r.budget_usd ?? 0).toFixed(2)}</span>
                        </span>
                      </div>
                      <p className="text-sm leading-snug">{r.prompt}</p>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      {/*
        The six production lines. NO station ribbon here, deliberately: a line
        can hold several runs sitting at different stations, and one ribbon can
        only show the furthest, the nearest, or a fiction. It belongs on an
        individual run card where it means exactly one thing.

        Idle lines stay visible rather than being hidden. Six is a small enough
        floor to show whole, and hiding the empty ones would mean nobody ever
        discovers `incident_response` exists.
      */}
      {finished.length > 0 && (
        <section className="mb-8">
          <h2 className="k-mono text-[11px] tracking-wider uppercase k-muted mb-2">
            {t("factory.section.history")}
          </h2>
          <div className="k-card overflow-hidden">
            {finished.map((r, i) => (
              <Link
                key={r.id}
                href={`/factory/${org.slug}/runs/${r.id}`}
                className="flex items-center gap-3 px-3.5 py-2.5 flex-wrap hover:opacity-80"
                style={{ borderTop: i ? "1px solid var(--line)" : undefined }}
              >
                <span className={`k-chip ${FINISHED_CHIP[r.status] ?? "k-chip-quiet"}`}>
                  {t(`factory.status.${r.status}`)}
                </span>
                <span className="text-[13px] truncate flex-1 min-w-0">{r.prompt}</span>
                <span className="k-muted text-[11px] truncate">{r.projects?.name ?? ""}</span>
                {me.can_see_costs && (
                  <span className="k-mono text-[11px] k-tabular k-muted">
                    ${Number(r.spend_usd ?? 0).toFixed(4)}
                  </span>
                )}
              </Link>
            ))}
          </div>
          {moreFinished && (
            <p className="k-muted text-[11px] mt-2">
              {t("factory.historyTruncated", { count: String(FINISHED_SHOWN) })}
            </p>
          )}
        </section>
      )}

      <h2 className="k-mono text-[11px] tracking-wider uppercase k-muted mb-2">
        {t("factory.section.lines")}
      </h2>
      <div className="k-card overflow-hidden">
        {WORKFLOW_ROWS.map((row, i) => {
          const onLine = runs.filter((r) => r.workflow_row === row);
          const lineWaiting = onLine.filter((r) => DECISION_GATES.has(gateOf(r.id))).length;
          return (
            <div
              key={row}
              className="flex items-center gap-3 px-3.5 py-2.5 flex-wrap"
              style={{
                borderTop: i ? "1px solid var(--line)" : undefined,
                opacity: onLine.length ? 1 : 0.55,
              }}
            >
              <span className="text-sm flex-1 min-w-0">{t(rowLabelKey(row))}</span>
              <span className="k-muted text-xs k-tabular">
                {onLine.length ? onLine.length : "—"}
              </span>
              {lineWaiting > 0 ? (
                <span className="k-chip k-chip-stale">{t("factory.needsYou")}</span>
              ) : (
                <span className="k-muted text-[11px]">
                  {onLine.length ? t("factory.lineWorking") : t("factory.lineIdle")}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/*
        THE MANY-RUN BANNER, and the only page that may use it.

        This lists twenty runs, some of which Karant BUILT via local-build.ts at
        gate 5. `AI_DRAFT_BANNER` asserts "It cannot execute code" — false the
        moment one row was built. `AI_DRAFT_BANNER_BUILT` says "for this" and
        "see build.log", singular and pointing at a file this page does not
        carry, so choosing it because SOME row built is wrong about the rest.

        So this claims nothing about execution either way and sends the reader
        to the run pages, which each know the truth about themselves. Carrying
        NO banner was the alternative and is what CLAUDE.md literally permits;
        it was rejected because this is the page that gets demonstrated.
      */}
      <pre className="k-mono text-[10px] k-muted mt-6 whitespace-pre-wrap leading-relaxed">
        {AI_DRAFT_BANNER_MANY}
      </pre>
    </div>
  );
}
