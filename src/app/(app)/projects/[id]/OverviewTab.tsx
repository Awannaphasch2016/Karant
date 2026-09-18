import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { loadProjectWorkflows, STATE_LABEL_KEY, type WorkflowSummary } from "@/lib/workflow/attention";
import { WORKFLOW_TYPES, workflowLabelKey } from "@/lib/factory/v2-model";
import { WorkflowCard } from "./WorkflowCard";
import { StartWorkflow } from "./StartWorkflow";
import type { DocumentHealth } from "./document-health";

/**
 * The project Overview — the workspace's default view since 2026-09-15.
 *
 * It replaced a "Workflows" tab that opened, on a new project, with "No workflow
 * has been started", a collapsed starter at the bottom and a separate "Chains"
 * section — nothing saying that documents come first, and every step of a chain
 * listed a second time as an unrelated card. It answers four questions, in the
 * order a person needs them:
 *
 *   1. WHERE DOES THIS PROJECT STAND — three steps that really are a sequence:
 *      documents must be searchable before a question can be answered from
 *      them, and work runs against both.
 *   2. HOW DO I START SOMETHING — a chain, or one workflow. Moved above the
 *      lists on 2026-09-16: it is the reason most visits happen, and under two
 *      lists that grow without limit it sank as the project was used.
 *   3. WHAT IS WAITING ON ME — only drawn when something is.
 *   4. WHAT WORK EXISTS — ONE list, in which a chain HOLDS its own workflows.
 *
 * Every figure here comes from the same reads the rest of the product uses:
 * `check_coverage` through `loadDocumentHealth`, and `loadProjectWorkflows`
 * (attention.ts) for what is waiting. Nothing is decided on this page.
 *
 * ---------------------------------------------------------------------------
 * A SINGLE WORKFLOW IS A "CHAIN OF ONE" UNDERNEATH, AND IS NOT DRAWN AS ONE
 * ---------------------------------------------------------------------------
 *
 * Since 0070 every run has a chain: `startRun` (v2-run.ts) inserts a
 * `run_chains` row with `plan: [{ line, chosenByHand: true }]` and status
 * `running`, and only the chain walker ever moves a chain to `done`. Drawn as a
 * chain, every finished one-off workflow sat under Active forever with a
 * "Running" chip over a step marked "Completed". So a chain of one is drawn as
 * the workflow it is — its RUN's own state decides where it goes — and only a
 * chain a person planned is drawn as a chain.
 */

type StepState = "ready" | "attention" | "next" | "later" | "active";

/* Literal class names, so the style guard can see every one of them. */
const STEP_CLASS: Record<StepState, string> = {
  ready: "k-step-ready",
  attention: "k-step-attention",
  next: "k-step-next",
  active: "k-step-active",
  later: "k-step-later",
};

const CHAIN_STATUS: Record<string, { key: string; chip: string; active: boolean }> = {
  planning:  { key: "chains.status.planning",  chip: "k-chip-quiet",  active: true },
  running:   { key: "chains.status.running",   chip: "k-chip-ink",    active: true },
  blocked:   { key: "chains.status.blocked",   chip: "k-chip-crit",   active: true },
  done:      { key: "chains.status.done",      chip: "k-chip-verify", active: false },
  failed:    { key: "chains.status.failed",    chip: "k-chip-crit",   active: false },
  abandoned: { key: "chains.status.abandoned", chip: "k-chip-stale",  active: false },
};

const DOT: Record<WorkflowSummary["state"], string> = {
  waiting: "k-dot-current",
  in_progress: "k-dot-current",
  completed: "k-dot-done",
  stopped: "k-dot-off",
};

/*
  Chain rows read. Chains of one are most of them, so the bound is generous; a
  run whose chain falls outside it is drawn as a plain workflow rather than
  dropped, and the list says it is bounded when it is.
*/
const CHAIN_LIMIT = 200;

type Chain = {
  id: string;
  orgId: string;
  status: string;
  name: string;
  planLines: string[];
  spendUsd: number;
  budgetUsd: number;
  /** A one-line plan a person picked by hand — `startRun`'s chain of one. */
  single: boolean;
};

const usd = (n: number, digits = 2) => `$${n.toFixed(digits)}`;

function isChainOfOne(plan: unknown): boolean {
  if (!Array.isArray(plan) || plan.length !== 1) return false;
  const first = plan[0];
  return typeof first === "object" && first !== null && (first as Record<string, unknown>).chosenByHand === true;
}

export async function OverviewTab({
  projectId,
  health,
  view,
  defaultModelId,
  modelHoldReason,
}: {
  projectId: string;
  health: DocumentHealth;
  view: "active" | "finished";
  defaultModelId: string | null;
  modelHoldReason: string | null;
}) {
  const supabase = await createClient();
  const t = await getT();

  const [list, chainRead, memberRead] = await Promise.all([
    loadProjectWorkflows(supabase, projectId),
    /*
      CHAINS BELONG TO THE PROJECT — #91 (Company → Projects → Workflows). RLS
      scopes the read. The chain pages stay under /factory/[orgSlug] (CHAINS.md
      §14); this is the way in, not a second copy of them.
    */
    supabase
      .from("run_chains")
      .select("id, org_id, status, output_name, prompt, plan, plan_lines, spend_usd, budget_usd")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(CHAIN_LIMIT),
    /* Which runs are a step of a chain — so they are drawn inside it, once. */
    supabase
      .from("runs")
      .select("id, chain_id")
      .eq("project_id", projectId)
      .not("chain_id", "is", null),
  ]);

  /* A failed read is SAID, never rendered as an empty list. */
  const readErrors = [
    ...health.errors,
    ...[chainRead.error?.message, memberRead.error?.message].filter((m): m is string => Boolean(m)),
  ];

  const chains: Chain[] = (chainRead.data ?? []).map((c) => ({
    id: c.id,
    orgId: c.org_id,
    status: c.status,
    name: (c.output_name ?? "").trim() || c.prompt.split("\n")[0].slice(0, 90),
    planLines: Array.isArray(c.plan_lines) ? c.plan_lines.filter((l): l is string => typeof l === "string") : [],
    spendUsd: Number(c.spend_usd) || 0,
    budgetUsd: Number(c.budget_usd) || 0,
    single: isChainOfOne(c.plan),
  }));
  const chainById = new Map(chains.map((c) => [c.id, c]));
  const planned = chains.filter((c) => !c.single);

  const chainOfRun = new Map<string, string>();
  for (const r of memberRead.data ?? []) if (r.chain_id) chainOfRun.set(r.id, r.chain_id);

  /*
    `list` is newest activity first, so the first run found for a line is its
    latest. A run joins a chain only when that chain is loaded AND was planned;
    every other run is drawn as itself, so nothing can fall out of the list.
  */
  const membersOf = new Map<string, WorkflowSummary[]>();
  const singles: WorkflowSummary[] = [];
  for (const w of list) {
    const chain = chainById.get(chainOfRun.get(w.runId) ?? "");
    if (chain && !chain.single) membersOf.set(chain.id, [...(membersOf.get(chain.id) ?? []), w]);
    else singles.push(w);
  }
  /*
    `karant_whoami()` carries no slug (org/current.ts says why), and the chain
    pages live under /factory/[orgSlug]. One lookup, only when there is a
    planned chain to link to; every chain in a project shares one org.
  */
  let orgSlug: string | null = null;
  if (planned.length > 0) {
    const { data: orgRow } = await supabase.from("orgs").select("slug").eq("id", planned[0].orgId).maybeSingle();
    orgSlug = orgRow?.slug ?? null;
  }

  const isActiveChain = (c: Chain) => CHAIN_STATUS[c.status]?.active ?? true;
  const waiting = list.filter((w) => w.state === "waiting");
  const activeChains = planned.filter(isActiveChain);
  const finishedChains = planned.filter((c) => !isActiveChain(c));
  const activeSingles = singles.filter((w) => w.state === "waiting" || w.state === "in_progress");
  const finishedSingles = singles.filter((w) => w.state === "completed" || w.state === "stopped");
  const inProgressCount = activeChains.length + singles.filter((w) => w.state === "in_progress").length;
  const finishedCount = finishedChains.length + finishedSingles.length;
  const activeCount = activeChains.length + activeSingles.length;

  /* ---- step 1: documents ------------------------------------------------- */
  const cov = health.coverage;
  const docsTotal = cov?.docsTotal ?? 0;
  const docsReady = cov?.docsEmbedded ?? 0;
  const docsUnread = !cov && health.errors.length > 0;
  const docsState: StepState =
    docsUnread ? "attention"
    : docsTotal === 0 ? "next"
    : health.needsAttention > 0 ? "attention"
    : docsReady === docsTotal ? "ready"
    : "active";

  /*
    ---- step 2: questions ------------------------------------------------------
    Worded from what the answer path DOES, which is `classify()` in
    src/lib/answer/gate.ts: exhaustive over `reason`, refusing EVERY question —
    commercial or not — for `no_commercial_documents_uploaded` (absent) and
    `commercial_documents_not_ready` (pending). The database's coverage_gate
    (0017) would allow a non-commercial question in the first of those, but
    nothing reads its `allowed`; a card promising "general questions work" would
    be contradicted by the first question asked.

    And when the step is blocked, its button is the FIX, not "Ask a question" —
    offering to ask beside a sentence saying questions are refused is a dead end.
    `missing_files` includes commercial documents that FAILED (0002: status <>
    'embedded'), and a failed file will never "finish processing", so those are
    named as failed.
  */
  const failedNames = new Set(health.failed.map((f) => f.filename));
  const failedCommercial = cov ? cov.missingFiles.filter((f) => failedNames.has(f)).length : 0;
  let qState: StepState;
  let qBody: string;
  let qAction: React.ReactNode = null;
  if (docsReady === 0 || !cov || cov.reason === "no_documents") {
    qState = "later";
    qBody = t("workspace.q.noDocs");
  } else if (cov.reason === "ok") {
    qState = "ready";
    qBody = t("workspace.q.ok");
    qAction = (
      <Link href={`/projects/${projectId}?tab=ask`} className="k-btn-ghost text-sm px-4 py-2 inline-block">
        {t("workspace.actions.ask")}
      </Link>
    );
  } else if (cov.reason === "no_commercial_documents_uploaded") {
    qState = "attention";
    qBody = t("workspace.q.noCommercial");
    qAction = (
      <Link href={`/upload?project=${projectId}`} className="k-btn-ghost text-sm px-4 py-2 inline-block">
        {t("workspace.q.fixUpload")}
      </Link>
    );
  } else if (cov.reason === "commercial_documents_not_ready" && failedCommercial > 0) {
    qState = "attention";
    qBody = t("workspace.q.commercialFailed", { count: failedCommercial });
    qAction = (
      <Link href={`/projects/${projectId}?tab=documents#attention`} className="k-btn-ghost text-sm px-4 py-2 inline-block">
        {t("workspace.q.fixFailed")}
      </Link>
    );
  } else if (cov.reason === "commercial_documents_not_ready") {
    qState = "attention";
    qBody = t("workspace.q.notReady", { count: cov.criticalTotal - cov.criticalEmbedded });
    qAction = (
      <Link href={`/projects/${projectId}?tab=documents`} className="k-btn-ghost text-sm px-4 py-2 inline-block">
        {t("workspace.q.fixProcessing")}
      </Link>
    );
  } else {
    /* An unknown reason prints RAW: it is a schema change, not a wording problem. */
    qState = "attention";
    qBody = cov.reason;
  }

  /* ---- step 3: work --------------------------------------------------------- */
  const anyWork = list.length > 0 || planned.length > 0;
  const workState: StepState =
    waiting.length > 0 ? "attention"
    : inProgressCount > 0 ? "active"
    : anyWork ? "ready"
    : docsReady > 0 ? "next"
    : "later";

  const stateLabel = (s: StepState) => t(`workspace.stepState.${s}`);
  const viewHref = (v: "active" | "finished") => (v === "active" ? `/projects/${projectId}` : `/projects/${projectId}?view=finished`);
  /*
    ONE LIST, URGENT FIRST — 2026-09-16.

    A "Waiting on you" band stood above this list and drew the same work a
    second time, so a project with one waiting workflow mentioned it THREE
    times: in step 3's count, as a card in the band, and as a row here. Worse,
    the two drawings disagreed in KIND — the band drew a chained run as a
    WORKFLOW card while this list draws its chain as a CHAIN row, so one job
    appeared as two different things.

    The band is gone rather than this list filtered. A list titled "work in
    this project" that silently omits the urgent items is the worse failure —
    a surface claiming a completeness it does not have. Everything stays,
    ordered by whether it needs a person.

    Nothing is lost: `ChainRow` already prints each line's own state, "Waiting
    on you" included, and `WorkflowCard` carries it for a single. Step 3 keeps
    its one-line count, which is a summary OF this list, not a second copy of
    it.
  */
  const needsPerson = (w: WorkflowSummary) => w.state === "waiting";
  const chainNeedsPerson = (c: Chain) =>
    (membersOf.get(c.id) ?? []).some(needsPerson) || c.status === "blocked";

  const shownChains = [...(view === "active" ? activeChains : finishedChains)]
    .sort((a, b) => Number(chainNeedsPerson(b)) - Number(chainNeedsPerson(a)));
  const shownSingles = [...(view === "active" ? activeSingles : finishedSingles)]
    .sort((a, b) => Number(needsPerson(b)) - Number(needsPerson(a)));

  return (
    <div className="space-y-10">
      {readErrors.length > 0 && (
        <p role="status" className="text-sm max-w-3xl" style={{ color: "var(--crit)" }}>
          {t("workspace.readError", { error: readErrors.join("; ") })}
        </p>
      )}

      {/* --- 1 · where this project stands --------------------------------- */}
      <section aria-labelledby="stand-title" className="k-steps-host">
        <h2 id="stand-title" className="text-base font-bold mb-3">{t("workspace.stand.title")}</h2>
        <ol className="k-steps">
          <Step n={1} title={t("workspace.step.documents")} state={docsState} stateLabel={stateLabel(docsState)}
            action={
              <Link href={`/upload?project=${projectId}`} className={`${docsState === "next" ? "k-btn" : "k-btn-ghost"} text-sm px-4 py-2 inline-block`}>
                {t("project.addDocuments")}
              </Link>
            }
          >
            {docsUnread ? (
              <p>{t("project.health.readError")}</p>
            ) : docsTotal === 0 ? (
              <p>{t("workspace.docs.none")}</p>
            ) : (
              <>
                <p className="k-tabular">{t("workspace.docs.ready", { ready: docsReady, total: docsTotal })}</p>
                <Meter value={docsReady} max={docsTotal} />
                {health.processing > 0 && (
                  <p className="k-muted text-xs mt-2">{t("workspace.docs.processing", { count: health.processing })}</p>
                )}
                {health.needsAttention > 0 && (
                  <p className="text-xs mt-1">
                    <Link href={`/projects/${projectId}?tab=documents#attention`} className="underline" style={{ color: "var(--stale-ink)" }}>
                      {t("workspace.docs.attention", { count: health.needsAttention })}
                    </Link>
                  </p>
                )}
              </>
            )}
          </Step>

          <Step n={2} title={t("workspace.step.questions")} state={qState} stateLabel={stateLabel(qState)} action={qAction}>
            <p>{qBody}</p>
          </Step>

          <Step n={3} title={t("workspace.step.work")} state={workState} stateLabel={stateLabel(workState)}
            action={
              workState === "later" ? null : (
                <Link href={`/projects/${projectId}#start-work`} className={`${workState === "next" ? "k-btn" : "k-btn-ghost"} text-sm px-4 py-2 inline-block`}>
                  {t("workspace.actions.start")}
                </Link>
              )
            }
          >
            {!anyWork ? (
              <p>{t("workspace.work.none")}</p>
            ) : (
              <ul className="space-y-0.5">
                {waiting.length > 0 && (
                  <li style={{ color: "var(--crit)" }} className="font-medium">{t("workspace.work.waiting", { count: waiting.length })}</li>
                )}
                {inProgressCount > 0 && <li>{t("workspace.work.inProgress", { count: inProgressCount })}</li>}
                {finishedCount > 0 && <li className="k-muted">{t("workspace.work.finished", { count: finishedCount })}</li>}
              </ul>
            )}
          </Step>
        </ol>
      </section>

      {/* --- 2 · start work -------------------------------------------------
          Moved above "Waiting on you" on 2026-09-16, asked for: starting work
          is why a person opens this tab on most days, and it sat under two
          lists that grow without limit, so it drifted further down the page the
          more the project was used. The header's "Start work" still lands here
          by fragment, and the run rail's `#start-workflow` still opens the
          single-workflow form inside it. */}
      <StartWorkflow
        projectId={projectId}
        lines={WORKFLOW_TYPES.map((w) => w.id)}
        defaultModelId={defaultModelId}
        modelHoldReason={modelHoldReason}
      />

      {/* --- 4 · the work, once ---------------------------------------------- */}
      <section aria-labelledby="work-title">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
          <h2 id="work-title" className="text-base font-bold">{t("workspace.list.title")}</h2>
          {/* scroll={false}: switching the view is not leaving the page. */}
          <nav className="k-seg" aria-label={t("workspace.view.aria")}>
            <Link href={viewHref("active")} scroll={false} aria-current={view === "active" ? "page" : undefined}>
              {t("workspace.view.active", { count: activeCount })}
            </Link>
            <Link href={viewHref("finished")} scroll={false} aria-current={view === "finished" ? "page" : undefined}>
              {t("workspace.view.finished", { count: finishedCount })}
            </Link>
          </nav>
        </div>

        {shownChains.length === 0 && shownSingles.length === 0 ? (
          <p className="k-muted text-sm">
            {view === "active" ? t("workspace.list.emptyActive") : t("workspace.list.emptyFinished")}
          </p>
        ) : (
          <ul className="space-y-2">
            {shownChains.map((c) => (
              <li key={c.id}>
                <ChainRow
                  chain={c}
                  members={membersOf.get(c.id) ?? []}
                  href={orgSlug ? `/factory/${orgSlug}/chains/${c.id}` : null}
                  t={t}
                />
              </li>
            ))}
            {shownSingles.map((w) => (
              <li key={w.runId}>
                <WorkflowCard summary={w} />
              </li>
            ))}
          </ul>
        )}
        {chains.length === CHAIN_LIMIT && (
          <p className="k-muted text-xs mt-2">{t("workspace.list.chainsCapped", { count: CHAIN_LIMIT })}</p>
        )}
      </section>

    </div>
  );
}

function Step({
  n,
  title,
  state,
  stateLabel,
  action,
  children,
}: {
  n: number;
  title: string;
  state: StepState;
  stateLabel: string;
  action: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className={`k-step ${STEP_CLASS[state]}`}>
      <div className="k-step-head">
        <span className="k-step-n" aria-hidden="true">{n}</span>
        <h3 className="k-step-title">{title}</h3>
        <span className="k-step-state">{stateLabel}</span>
      </div>
      <div className="k-step-body">{children}</div>
      {action && <div className="k-step-foot">{action}</div>}
    </li>
  );
}

/* Decorative: the sentence above it already says the figure, so the bar is hidden from assistive tech. */
function Meter({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="k-meter mt-2" aria-hidden="true">
      <div className="k-meter-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

function ChainRow({
  chain: c,
  members,
  href,
  t,
}: {
  chain: Chain;
  members: WorkflowSummary[];
  href: string | null;
  t: Awaited<ReturnType<typeof getT>>;
}) {
  const status = CHAIN_STATUS[c.status];
  const runFor = (line: string) => members.find((m) => m.workflowRow === line);
  const done = c.planLines.filter((l) => runFor(l)?.state === "completed").length;

  return (
    <div className="k-card">
      <div className="px-4 pt-3 pb-2 flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="k-chip k-chip-quiet">{t("workspace.chain.kind")}</span>
            {href ? (
              <Link href={href} className="font-bold text-sm hover:underline break-words">{c.name}</Link>
            ) : (
              <span className="font-bold text-sm break-words">{c.name}</span>
            )}
          </div>
          {c.planLines.length > 0 && (
            <p className="k-muted text-xs mt-1 k-tabular">{t("workspace.chain.steps", { done, total: c.planLines.length })}</p>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs flex-wrap">
          {/* An unlisted status prints RAW — an unknown value is a schema change. */}
          <span className={`k-chip ${status?.chip ?? "k-chip-quiet"}`}>{status ? t(status.key) : c.status}</span>
          <span className="k-muted k-tabular">
            {t("workspace.chain.budget", { spent: usd(c.spendUsd), budget: usd(c.budgetUsd, 0) })}
          </span>
        </div>
      </div>

      {c.planLines.length === 0 ? (
        /* "Still being planned" only while it is; a chain stopped before its plan says so. */
        <p className="k-muted text-xs px-4 pb-3">
          {c.status === "planning" ? t("workspace.chain.planning") : t("workspace.chain.noPlan")}
        </p>
      ) : (
        <ol className="k-tree px-4 pb-1">
          {c.planLines.map((line, i) => {
            const run = runFor(line);
            const label = t(workflowLabelKey(line));
            /*
              A BLOCKED CHAIN IS PARKED, NOT RUNNING. The walker sets `blocked`
              when a decision is owed (api/chains/walk); once it is accepted the
              run stops counting as waiting, but the chain stays parked until a
              person presses "Run to the next stop". Its step said "In progress"
              beside a "Waiting on you" chip — two answers, and the wrong one on
              the step. It now says what the chain page says.
            */
            const parked = c.status === "blocked" && run?.state === "in_progress";
            const stepLabel = !run
              ? t("workspace.chain.notStarted")
              : parked
                ? t("workspace.chain.readyToContinue")
                : t(STATE_LABEL_KEY[run.state]);
            const personsMove = run?.state === "waiting" || parked;
            return (
              <li key={`${line}-${i}`} className="k-tree-item">
                <span className="k-tree-i">{i + 1}</span>
                <span className={`k-dot ${run ? DOT[run.state] : "k-dot-off"}`} aria-hidden="true" />
                {run ? (
                  <Link href={run.href} className="min-w-0 truncate hover:underline">{label}</Link>
                ) : (
                  <span className="min-w-0 truncate k-muted">{label}</span>
                )}
                <span
                  className="ml-auto pl-3 text-xs text-right shrink-0"
                  style={personsMove ? { color: "var(--crit)", fontWeight: 600 } : { color: "var(--muted)" }}
                >
                  {stepLabel}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
