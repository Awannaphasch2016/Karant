import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getLocale, getT, labelOrRaw, type Translate } from "@/lib/i18n/dictionary";
import { loadOrgWorkflows, groupByState } from "@/lib/workflow/attention";
import { runHref } from "@/lib/runs/href";
import { AI_DRAFT_BANNER_MANY } from "@/lib/ai/draft-banner";
import { WorkflowCard } from "../projects/[id]/WorkflowCard";
import { AutoRefresh } from "../agents/AutoRefresh";

export const dynamic = "force-dynamic";

/**
 * The coordination pane (#96): one org-scoped surface unifying what the two
 * machines are doing, what is waiting on a person, and — for the first time —
 * what the RUNNERS registered against this org look like (0049: `runners` and
 * `runner_jobs` had zero UI; their identity and heartbeat columns come free).
 *
 * Reuse, not reinvention: the workflow list is `loadOrgWorkflows` rendered
 * through the SAME WorkflowCard the project workspace uses; a job links to its
 * run through the SAME `runHref` /agents uses; the runner wording reuses the
 * `runner.*` dictionary the deleted runner page left behind.
 *
 * Poll, not Realtime — issue #96 item 5 defers Realtime; 3 seconds matches
 * /agents.
 *
 * READ RULES this page holds to:
 * - `runners` carries `refresh_token` and is therefore NEVER granted
 *   table-level SELECT (0049, after 0041's lesson) — the columns below are
 *   the enumerated readable set, and the secret is excluded by never being
 *   included. Selecting `*` here would 42501 for every caller.
 * - `runners_sel` RLS is `can_manage_permissions(org_id)`: a non-admin gets
 *   ZERO ROWS, not an error. Zero rows for a non-admin is "not visible to
 *   you", never "none registered" — two different sentences below.
 * - Every read checks its error (an unchecked PostgREST error reads the same
 *   as success). An error renders "could not load"; only a clean empty result
 *   renders "none".
 */

const JOB_FETCH_LIMIT = 25;

/*
  When "last seen" turns into a staleness flag. A DISPLAY judgement only —
  nothing in 0049 defines a heartbeat cadence, so this number authorises
  nothing and gates nothing; it decides which chip colour a timestamp gets.
*/
const RUNNER_STALE_MS = 10 * 60 * 1000;

/* How many finished workflows the recent section shows — same judgement as
   /agents' FINISHED_SHOWN: live and waiting rows are never truncated here. */
const RECENT_SHOWN = 10;

/* `runners.transport` CHECK in 0049. A data value, not a label: an unlisted
   transport prints RAW — a new transport is a schema change, and inventing
   wording for it would hide that. Keys reused from the runner dictionary. */
const TRANSPORT_LABEL_KEY: Record<string, string> = {
  self_hosted: "runner.sandbox.selfHosted",
  sandbox: "runner.sandbox.managedSandbox",
};

/* `runner_jobs.state` CHECK in 0049 — same rule, unknown prints raw. */
const JOB_STATE: Record<string, { labelKey: string; chip: string }> = {
  queued:    { labelKey: "pane.jobState.queued",    chip: "k-chip-quiet" },
  claimed:   { labelKey: "pane.jobState.claimed",   chip: "k-chip-verify" },
  done:      { labelKey: "pane.jobState.done",      chip: "k-chip-ink" },
  failed:    { labelKey: "pane.jobState.failed",    chip: "k-chip-crit" },
  abandoned: { labelKey: "pane.jobState.abandoned", chip: "k-chip-crit" },
};

type RunnerRow = {
  id: string;
  label: string;
  transport: string;
  last_seen_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

type JobRow = {
  id: string;
  run_id: string;
  runner_id: string | null;
  state: string;
  attempts: number;
  claimed_at: string | null;
  last_error: string | null;
  created_at: string;
  ended_at: string | null;
};

type JobRun = {
  id: string;
  chain_id: string | null;
  engine: string | null;
  output_name: string | null;
  orgs: { slug: string } | null;
};

/* Loaded-or-failed, never conflated: `[]` with ok:true is a fact ("none"),
   an error is a different fact ("could not load"), and a page handed a bare
   `[]` could not tell them apart — attention.ts's error policy, kept here. */
type Loaded<T> = { ok: true; rows: T[] } | { ok: false; message: string };

/* Relative time in the reader's language; never an invented label. */
function relative(iso: string, locale: string, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

export default async function PanePage() {
  const supabase = await createClient();
  const { current } = await getCurrentOrg();
  if (!current) redirect("/onboarding");
  const [t, locale] = await Promise.all([getT(), getLocale()]);

  /* ---- workflows: the attention fold, all states ---------------------- */
  const grouped = groupByState(await loadOrgWorkflows(supabase, current.org_id));
  const recent = [...grouped.completed, ...grouped.stopped]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, RECENT_SHOWN);
  const anyWorkflow =
    grouped.waiting.length + grouped.in_progress.length + recent.length > 0;

  /* ---- runners: enumerated columns only (0049 — see header) ----------- */
  const runnersQ = await supabase
    .from("runners")
    .select("id, label, transport, last_seen_at, revoked_at, created_at")
    .eq("org_id", current.org_id)
    .order("created_at", { ascending: false });
  const runners: Loaded<RunnerRow> = runnersQ.error
    ? { ok: false, message: runnersQ.error.message }
    : {
        ok: true,
        rows: (runnersQ.data ?? []).map((r) => ({
          id: r.id, label: r.label, transport: r.transport,
          last_seen_at: r.last_seen_at, revoked_at: r.revoked_at, created_at: r.created_at,
        })),
      };

  /* ---- runner jobs: table-level SELECT granted; RLS scopes to runs the
          caller can already see ---------------------------------------- */
  const jobsQ = await supabase
    .from("runner_jobs")
    .select("id, run_id, runner_id, state, attempts, claimed_at, last_error, created_at, ended_at")
    .eq("org_id", current.org_id)
    .order("created_at", { ascending: false })
    .limit(JOB_FETCH_LIMIT);
  const jobs: Loaded<JobRow> = jobsQ.error
    ? { ok: false, message: jobsQ.error.message }
    : {
        ok: true,
        rows: (jobsQ.data ?? []).map((j) => ({
          id: j.id, run_id: j.run_id, runner_id: j.runner_id, state: j.state,
          attempts: j.attempts, claimed_at: j.claimed_at, last_error: j.last_error,
          created_at: j.created_at, ended_at: j.ended_at,
        })),
      };

  /* The runs those jobs belong to, for the canonical link (shared runHref). */
  const jobRuns = new Map<string, JobRun>();
  if (jobs.ok && jobs.rows.length > 0) {
    const runIds = Array.from(new Set(jobs.rows.map((j) => j.run_id)));
    const runsQ = await supabase
      .from("runs")
      .select("id, chain_id, engine, output_name, orgs(slug)")
      .in("id", runIds);
    /* A failure here degrades the LINK only — the job rows still render. */
    if (!runsQ.error) {
      for (const r of runsQ.data ?? []) {
        jobRuns.set(r.id, {
          id: r.id, chain_id: r.chain_id, engine: r.engine,
          output_name: r.output_name, orgs: r.orgs,
        });
      }
    }
  }

  const runnerLabel = new Map<string, string>();
  if (runners.ok) for (const r of runners.rows) runnerLabel.set(r.id, r.label);

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <AutoRefresh seconds={3} />

      <header className="mb-6">
        <h1 className="text-2xl font-bold">{t("pane.title")}</h1>
        <p className="k-muted text-sm mt-1">{t("pane.lede")}</p>
      </header>

      {/* -------------------------------------------------------------- */}
      {grouped.waiting.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-bold mb-3" style={{ color: "var(--crit)" }}>
            {t("pane.waiting", { count: grouped.waiting.length })}
          </h2>
          <div className="space-y-3">
            {grouped.waiting.map((w) => <WorkflowCard key={w.runId} summary={w} />)}
          </div>
        </section>
      )}

      <section className="mb-8">
        <h2 className="text-sm font-bold mb-3">
          {t("pane.running", { count: grouped.in_progress.length })}
        </h2>
        {grouped.in_progress.length === 0 ? (
          <div className="k-card p-6 text-center k-muted text-sm">{t("pane.noneRunning")}</div>
        ) : (
          <div className="space-y-3">
            {grouped.in_progress.map((w) => <WorkflowCard key={w.runId} summary={w} />)}
          </div>
        )}
      </section>

      {recent.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-bold mb-3">{t("pane.recent", { count: recent.length })}</h2>
          <div className="space-y-3">
            {recent.map((w) => <WorkflowCard key={w.runId} summary={w} />)}
          </div>
        </section>
      )}

      {/* -------------------------------------------------------------- */}
      <section className="mb-8">
        <h2 className="text-sm font-bold mb-1">{t("runner.heading")}</h2>
        <p className="k-muted text-xs mb-3">{t("runner.lede")}</p>
        {!runners.ok ? (
          <div className="k-card p-4 text-sm" style={{ color: "var(--crit)" }}>
            {t("pane.runnersLoadFailed", { error: runners.message })}
          </div>
        ) : runners.rows.length === 0 ? (
          <div className="k-card p-6 text-center k-muted text-sm">
            {/* RLS on `runners` shows rows to admins and owners only, so an
                empty list means two different things depending on who asks —
                and only one of them is "none registered". The flag is a
                courtesy; the zero rows themselves came from the policy. */}
            {current.can_manage_people ? t("runner.none") : t("pane.runnersAdminOnly")}
          </div>
        ) : (
          <div className="space-y-2">
            {runners.rows.map((r) => (
              <RunnerCard key={r.id} runner={r} t={t} locale={locale} />
            ))}
          </div>
        )}
      </section>

      {/* -------------------------------------------------------------- */}
      <section className="mb-8">
        <h2 className="text-sm font-bold mb-3">{t("pane.jobs")}</h2>
        {!jobs.ok ? (
          <div className="k-card p-4 text-sm" style={{ color: "var(--crit)" }}>
            {t("pane.jobsLoadFailed", { error: jobs.message })}
          </div>
        ) : jobs.rows.length === 0 ? (
          <div className="k-card p-6 text-center k-muted text-sm">{t("pane.jobsNone")}</div>
        ) : (
          <div className="space-y-2">
            {jobs.rows.map((j) => (
              <JobCard
                key={j.id}
                job={j}
                run={jobRuns.get(j.run_id) ?? null}
                runnerLabel={j.runner_id ? runnerLabel.get(j.runner_id) ?? null : null}
                t={t}
                locale={locale}
              />
            ))}
          </div>
        )}
      </section>

      {anyWorkflow && (
        <p className="k-muted text-xs whitespace-pre-line mt-8"
           style={{ borderTop: "1px solid var(--line)", paddingTop: "0.6rem" }}>
          {AI_DRAFT_BANNER_MANY}
        </p>
      )}
    </div>
  );
}

function RunnerCard({ runner: r, t, locale }: { runner: RunnerRow; t: Translate; locale: string }) {
  const revoked = r.revoked_at !== null;
  const seenMs = r.last_seen_at ? Date.parse(r.last_seen_at) : NaN;
  const stale = !revoked && (Number.isNaN(seenMs) || Date.now() - seenMs > RUNNER_STALE_MS);
  return (
    <article className="k-card p-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <span className="font-bold text-sm">{r.label}</span>
          <span className="k-chip k-chip-quiet">
            {labelOrRaw(t, TRANSPORT_LABEL_KEY[r.transport] ?? "", r.transport)}
          </span>
          {revoked && <span className="k-chip k-chip-crit">{t("runner.revoked")}</span>}
          {stale && <span className="k-chip k-chip-stale">{t("pane.stale")}</span>}
        </div>
        <span className="k-muted text-xs shrink-0">
          {r.last_seen_at
            ? t("runner.lastSeen", { when: relative(r.last_seen_at, locale) })
            : t("runner.never")}
        </span>
      </div>
    </article>
  );
}

function JobCard({
  job: j, run, runnerLabel, t, locale,
}: {
  job: JobRow;
  run: JobRun | null;
  runnerLabel: string | null;
  t: Translate;
  locale: string;
}) {
  const s = JOB_STATE[j.state] ?? null;
  return (
    <article className="k-card p-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          {/* Unknown state prints RAW — a new state is a schema change. */}
          <span className={`k-chip ${s ? s.chip : "k-chip-quiet"}`}>
            {s ? t(s.labelKey) : j.state}
          </span>
          {runnerLabel && <span className="k-muted text-xs">{runnerLabel}</span>}
          <span className="k-muted text-xs k-tabular">
            {t("pane.attempts", { count: j.attempts })}
          </span>
        </div>
        <div className="k-muted text-xs shrink-0 flex items-center gap-3">
          <time dateTime={j.ended_at ?? j.claimed_at ?? j.created_at}>
            {relative(j.ended_at ?? j.claimed_at ?? j.created_at, locale)}
          </time>
          {run && (
            <Link href={runHref(run)} className="underline">
              {t("agents.detail.open")}
            </Link>
          )}
        </div>
      </div>
      {run?.output_name && (
        <div className="k-mono k-muted text-xs mt-1">{run.output_name}</div>
      )}
      {j.last_error && (
        <p className="k-mono text-xs mt-2 break-words" style={{ color: "var(--crit)" }}>
          {j.last_error}
        </p>
      )}
    </article>
  );
}
