import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AutoRefresh } from "./AutoRefresh";
import { AI_DRAFT_BANNER } from "@/lib/ai/draft-banner";

export const dynamic = "force-dynamic";

// The eleven universal cognitive functions. current_function is a LABEL derived
// from what a segment produced — it drives this ribbon and authorises nothing.
const FUNCTIONS = [
  "Trigger", "Perceive", "Interpret", "Reconstruct Context", "Evaluate",
  "Decide", "Plan", "Execute", "Verify", "Confirm", "Continue",
];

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

const STATUS: Record<string, { label: string; chip: string }> = {
  queued:      { label: "Queued",       chip: "k-chip-quiet" },
  running:     { label: "Running",      chip: "k-chip-verify" },
  blocked_ask: { label: "Waiting on you", chip: "k-chip-stale" },
  done:        { label: "Finished",     chip: "k-chip-ink" },
  failed:      { label: "Failed",       chip: "k-chip-crit" },
  abandoned:   { label: "Abandoned",    chip: "k-chip-crit" },
};

const ASK_REASON: Record<string, string> = {
  missing_document: "A required document is not in the corpus",
  ambiguous_scope:  "The scope is ambiguous",
  document_conflict:"Two documents contradict each other",
  budget:           "Budget ceiling reached",
  loop:             "Going in circles",
  agent_requested:  "The agent asked for clarification",
  risk:             "The proposed action is risky",
};

function Ribbon({ current, status }: { current: number | null; status: string }) {
  return (
    <div className="flex items-center gap-1" role="img"
         aria-label={current ? `At step ${current}: ${FUNCTIONS[current - 1]}` : "Not started"}>
      {FUNCTIONS.map((label, i) => {
        const n = i + 1;
        const cls =
          current == null || n > current ? "k-dot-off"
          : n === current && status === "running" ? "k-dot-current"
          : "k-dot-done";
        return <span key={label} className={`k-dot ${cls}`} title={`${n}. ${label}`} />;
      })}
    </div>
  );
}

export default async function AgentsPage() {
  const supabase = await createClient();

  const { data: runs } = await supabase
    .from("runs")
    .select(
      "id, mode, workflow_row, prompt, status, current_function, spend_usd, budget_usd, " +
      "open_items, created_at, last_event_at, ended_at, " +
      "projects(name, clients(name)), " +
      "asks!asks_run_id_fkey(id, reason, headline, state, deadline)",
    )
    .order("last_event_at", { ascending: false })
    .limit(RUN_FETCH_LIMIT);

  const all = runs ?? [];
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
          <h1 className="text-2xl font-bold">Running agents</h1>
          <p className="k-muted text-sm mt-1">
            Refreshes every 3 seconds · {working.length} running · {needsYou.length} waiting on you
          </p>
        </div>
      </header>

      {/* ------------------------------------------------------------------ */}
      {needsYou.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-bold mb-3" style={{ color: "var(--stale)" }}>
            Waiting on you · {needsYou.length}
          </h2>
          <div className="space-y-3">
            {needsYou.map((r: any) => <RunCard key={r.id} run={r} />)}
          </div>
        </section>
      )}

      <section className="mb-8">
        <h2 className="text-sm font-bold mb-3">Running · {working.length}</h2>
        {working.length === 0 ? (
          <div className="k-card p-6 text-center k-muted text-sm">
            No agent is running right now.
          </div>
        ) : (
          <div className="space-y-3">
            {working.map((r: any) => <RunCard key={r.id} run={r} />)}
          </div>
        )}
      </section>

      {finished.length > 0 && (
        <section>
          <h2 className="text-sm font-bold mb-3">Finished · {finished.length}</h2>
          <div className="space-y-3">
            {finished.slice(0, FINISHED_SHOWN).map((r: any) => <RunCard key={r.id} run={r} />)}
          </div>
        </section>
      )}
    </div>
  );
}

function RunCard({ run }: { run: any }) {
  const s = STATUS[run.status] ?? STATUS.queued;
  const openAsk = (run.asks ?? []).find((a: any) => a.state === "open");
  const spent = Number(run.spend_usd ?? 0);
  const budget = Number(run.budget_usd ?? 0);
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const openItems = Array.isArray(run.open_items) ? run.open_items.length : 0;

  return (
    <article className="k-card p-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <span className={`k-chip ${s.chip}`}>{s.label}</span>
            <span className="k-chip k-chip-quiet">{run.mode === "ask" ? "ask" : "run"}</span>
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
            aria-label="budget used"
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
        <Ribbon current={run.current_function} status={run.status} />
        <span className="k-muted text-xs">
          {run.current_function
            ? `${run.current_function}. ${FUNCTIONS[run.current_function - 1]}`
            : "Not started"}
          {openItems > 0 && ` · ${openItems} open item${openItems === 1 ? "" : "s"}`}
        </span>
      </div>

      {openAsk && (
        <div
          className="mt-3 p-3 rounded-lg"
          style={{ background: "var(--stale-bg)", borderLeft: "2px solid var(--stale)" }}
        >
          <div className="k-mono text-[10px] uppercase tracking-wide mb-1"
               style={{ color: "var(--stale)" }}>
            {ASK_REASON[openAsk.reason] ?? openAsk.reason}
          </div>
          <p className="text-sm mb-2">{openAsk.headline}</p>
          <div className="flex items-center gap-3 flex-wrap">
            <Link href={`/asks/${openAsk.id}`} className="k-btn text-xs px-3 py-1.5 inline-block">
              Answer
            </Link>
            {openAsk.deadline && (
              <span className="k-muted text-xs">
                Due {new Date(openAsk.deadline).toLocaleString("en-GB", {
                  dateStyle: "short", timeStyle: "short",
                })}
                {" — past that the run is abandoned. Nothing answers on your behalf."}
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
          */}
          {AI_DRAFT_BANNER}
        </p>
      )}
    </article>
  );
}
