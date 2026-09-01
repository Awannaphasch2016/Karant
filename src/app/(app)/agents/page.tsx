import { StopButton } from "./StopButton";
import { STATION_LABEL_KEYS } from "@/lib/factory/config";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AutoRefresh } from "./AutoRefresh";
import { bannerForRun, builtRunIds } from "@/lib/factory/built-runs";
import { getT, type Translate } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

// The eleven universal cognitive functions. current_function is a LABEL derived
// from what a segment produced — it drives this ribbon and authorises nothing.
const FUNCTION_KEYS = STATION_LABEL_KEYS;

/**
 * How many runs this page pulls, and how many finished ones it shows.
 *
 * Named because the numbers are a judgement, not an accident: the page polls
 * every 3 seconds, so RUN_FETCH_LIMIT is the per-poll cost, and an org past it
 * has outgrown a flat list and needs filters — which is S6.
 *
 * Live runs are never truncated. Only the finished list is capped, because
 * hiding a run that is waiting on you is the one thing this page must not do.
 */
const RUN_FETCH_LIMIT = 60;
const FINISHED_SHOWN = 15;

/** Run states, from the CHECK constraint on `runs.status` in 0001_init.sql. */
const LIVE_STATES = ["blocked_ask", "running", "queued"] as const;

const STATUS: Record<string, { labelKey: string; chip: string }> = {
  queued:      { labelKey: "agents.status.queued",      chip: "k-chip-quiet" },
  running:     { labelKey: "agents.status.running",     chip: "k-chip-verify" },
  blocked_ask: { labelKey: "agents.status.blocked_ask", chip: "k-chip-stale" },
  done:        { labelKey: "agents.status.done",        chip: "k-chip-ink" },
  failed:      { labelKey: "agents.status.failed",      chip: "k-chip-crit" },
  abandoned:   { labelKey: "agents.status.abandoned",   chip: "k-chip-crit" },
};

/* `asks.reason` codes. An unlisted one prints raw — a new code is a schema
   change, and inventing wording for it would hide that. */
const ASK_REASONS = new Set([
  "missing_document", "ambiguous_scope", "document_conflict",
  "budget", "loop", "agent_requested", "risk",
]);

function Ribbon({
  current,
  status,
  t,
}: {
  current: number | null;
  status: string;
  t: Translate;
}) {
  return (
    <div
      className="flex items-center gap-1"
      role="img"
      aria-label={
        current
          ? t("agents.atStep", { step: current, label: t(FUNCTION_KEYS[current - 1]) })
          : t("agents.notStarted")
      }
    >
      {FUNCTION_KEYS.map((key, i) => {
        const n = i + 1;
        const cls =
          current == null || n > current ? "k-dot-off"
          : n === current && status === "running" ? "k-dot-current"
          : "k-dot-done";
        return <span key={key} className={`k-dot ${cls}`} title={`${n}. ${t(key)}`} />;
      })}
    </div>
  );
}

export default async function AgentsPage() {
  const supabase = await createClient();
  const t = await getT();

  const { data: runs } = await supabase
    .from("runs")
    .select(
      "id, mode, workflow_row, prompt, status, current_function, spend_usd, budget_usd, " +
      "open_items, created_at, last_event_at, ended_at, engine, chain_id, " +
      /* For the canonical run URL. /agents is cross-org, so the slug cannot come
         from a cookie — and karant_whoami does not return one. */
      "orgs(slug), " +
      "projects(name, clients(name)), " +
      "asks!asks_run_id_fkey(id, reason, headline, state, deadline)",
    )
    .order("last_event_at", { ascending: false })
    .limit(RUN_FETCH_LIMIT);

  const all = runs ?? [];

  /*
    WHICH OF THESE RUNS KARANT ACTUALLY BUILT.

    One query for the page, not one per card. The banner under a completed card
    claims "It cannot execute code", and `local-build.ts` makes that false on any
    run where it executed — so the claim has to be decided per run rather than
    hard-coded. `built-runs.ts` says why the artifact row is the right source.

    This became reachable for CHAINED runs on 2026-08-20: until the walk was
    fixed to close a finished run, a chained run's status stayed `running`
    forever and the `status === "done"` banner below never rendered for one.
  */
  const built = await builtRunIds(supabase, all.map((r: any) => r.id as string));

  const needsYou = all.filter((r: any) => r.status === "blocked_ask");
  const working = all.filter((r: any) => r.status === "running" || r.status === "queued");
  const finished = all.filter(
    (r: any) => !LIVE_STATES.includes(r.status),
  );

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <AutoRefresh seconds={3} />

      <header className="mb-6 flex items-baseline justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">{t("agents.title")}</h1>
          <p className="k-muted text-sm mt-1">
            {t("agents.refresh", { running: working.length, waiting: needsYou.length })}
          </p>
        </div>
      </header>

      {/* ------------------------------------------------------------------ */}
      {needsYou.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-bold mb-3" style={{ color: "var(--stale)" }}>
            {t("agents.waitingOn", { count: needsYou.length })}
          </h2>
          <div className="space-y-3">
            {needsYou.map((r: any) => <RunCard key={r.id} run={r} t={t} built={built.has(r.id)} />)}
          </div>
        </section>
      )}

      <section className="mb-8">
        <h2 className="text-sm font-bold mb-3">{t("agents.running", { count: working.length })}</h2>
        {working.length === 0 ? (
          <div className="k-card p-6 text-center k-muted text-sm">{t("agents.noneRunning")}</div>
        ) : (
          <div className="space-y-3">
            {working.map((r: any) => <RunCard key={r.id} run={r} t={t} built={built.has(r.id)} />)}
          </div>
        )}
      </section>

      {finished.length > 0 && (
        <section>
          <h2 className="text-sm font-bold mb-3">{t("agents.finished", { count: finished.length })}</h2>
          <div className="space-y-3">
            {finished.slice(0, FINISHED_SHOWN).map((r: any) => <RunCard key={r.id} run={r} t={t} built={built.has(r.id)} />)}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * Where a run actually lives.
 *
 * Three shapes, decided by two columns 0062 and 0069 put on the row: a CHAINED
 * run belongs to its line inside its chain, a V2 run to the eleven-station view,
 * a Factory run to the eight-gate one. The legacy flat URL is the fallback
 * rather than an error — that page redirects by engine, so a row that somehow
 * arrives without its slug still lands somewhere true.
 */
function runHref(run: any): string {
  const slug = run.orgs?.slug as string | undefined;
  if (!slug) return `/agents/${run.id}`;
  if (run.chain_id) return `/factory/${slug}/chains/${run.chain_id}/${run.id}`;
  return run.engine === "v2"
    ? `/factory/${slug}/v2/${run.id}`
    : `/factory/${slug}/runs/${run.id}`;
}

function RunCard({ run, t, built }: { run: any; t: Translate; built: boolean }) {
  const s = STATUS[run.status] ?? STATUS.queued;
  const openAsk = (run.asks ?? []).find((a: any) => a.state === "open");
  const spent = Number(run.spend_usd ?? 0);
  const budget = Number(run.budget_usd ?? 0);
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const openItems = Array.isArray(run.open_items) ? run.open_items.length : 0;

  return (
    /*
      The whole card is a link, with Stop lifted OUT of it.

      A button inside an anchor is invalid HTML and behaves differently in every
      browser — the click either navigates, or stops the run, or both, and which
      one you get depends on where the pointer landed. So the link wraps the
      readable part and the control sits beside it.
    */
    <article className="k-card p-4">
      <div className="flex items-start justify-between gap-2 flex-wrap mb-1">
        {/*
          THE CANONICAL RUN URL, not this dashboard's own view.

          /agents stays the "what needs me now" list; a run has ONE page, under
          the org whose work it is. Two pages showing the same run is how they
          drift, and an org-less URL cannot say whose run it is when a person
          belongs to more than one.
        */}
        <Link href={runHref(run)} className="text-xs underline k-muted">
          {t("agents.detail.open")}
        </Link>
        <StopButton runId={run.id} status={run.status} />
      </div>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <span className={`k-chip ${s.chip}`}>{t(s.labelKey)}</span>
            <span className="k-chip k-chip-quiet">
              {run.mode === "ask" ? t("agents.mode.ask") : t("agents.mode.run")}
            </span>
            {run.workflow_row && (
              <span className="k-chip k-chip-quiet">{run.workflow_row.replace(/_/g, " ")}</span>
            )}
            <span className="k-muted text-xs truncate">
              {run.projects?.clients?.name} · {run.projects?.name}
            </span>
          </div>
          <p className="text-sm leading-snug">{run.prompt}</p>
        </div>

        <div className="shrink-0 text-right">
          <div className="k-mono text-xs k-tabular">
            ${spent.toFixed(4)}
            <span className="k-muted"> / ${budget.toFixed(2)}</span>
          </div>
          <div
            className="mt-1 h-1 w-24 rounded-full overflow-hidden"
            style={{ background: "var(--line)" }}
            role="progressbar"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t("agents.budgetUsed")}
          >
            <div
              className="h-full"
              style={{
                width: `${pct}%`,
                background: pct > 80 ? "var(--crit)" : "var(--verify)",
              }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 mt-3 flex-wrap">
        <Ribbon current={run.current_function} status={run.status} t={t} />
        <span className="k-muted text-xs">
          {run.current_function
            ? `${run.current_function}. ${t(FUNCTION_KEYS[run.current_function - 1])}`
            : t("agents.notStarted")}
          {openItems > 0 &&
            (openItems === 1
              ? t("agents.openItemsOne")
              : t("agents.openItemsMany", { count: openItems }))}
        </span>
      </div>

      {openAsk && (
        <div
          className="mt-3 p-3 rounded-lg"
          style={{ background: "var(--stale-bg)", borderLeft: "2px solid var(--stale)" }}
        >
          <div className="k-mono text-[10px] uppercase tracking-wide mb-1"
               style={{ color: "var(--stale)" }}>
            {ASK_REASONS.has(openAsk.reason)
              ? t(`agents.reason.${openAsk.reason}`)
              : openAsk.reason}
          </div>
          <p className="text-sm mb-2">{openAsk.headline}</p>
          <div className="flex items-center gap-3 flex-wrap">
            <Link href={`/asks/${openAsk.id}`} className="k-btn text-xs px-3 py-1.5 inline-block">
              {t("agents.answer")}
            </Link>
            {openAsk.deadline && (
              <span className="k-muted text-xs">
                {t("agents.due", {
                  when: new Date(openAsk.deadline).toLocaleString("en-GB", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }),
                })}
                {t("agents.dueNote")}
              </span>
            )}
          </div>
        </div>
      )}

      {/* The one thing this page must never let a reader assume. */}
      {run.status === "done" && (
        <p
          className="k-muted text-xs mt-3 whitespace-pre-line"
          style={{ borderTop: "1px solid var(--line)", paddingTop: "0.6rem" }}
        >
          {/*
            FROM THE CONSTANT, never retyped. This used to be the same words
            joined with an em dash where CLAUDE.md uses a line break — so the
            banner on screen and the banner in the spec were two different
            strings, which is the drift S6 says was already fixed and was not.
            `whitespace-pre-line` renders the newline the spec actually has.

            AND WHICH constant is now a question about THE RUN. It was
            hard-coded to the one saying "It cannot execute code", which
            `local-build.ts` makes false on any run where it executed — the
            archive for such a run has said so since 2026-08-09 while this card
            went on denying it.
          */}
          {bannerForRun(built)}
        </p>
      )}
    </article>
  );
}
