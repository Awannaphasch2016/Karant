import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { loadProjectWorkflows, groupByState } from "@/lib/workflow/attention";
import { WORKFLOW_TYPES } from "@/lib/factory/v2-model";
import { resolveModel } from "@/lib/ai/catalogue";
import { ProjectActions } from "../ProjectActions";
import { EditProjectName } from "../EditProjectName";
import { DocumentsTab } from "./DocumentsTab";
import { AskTab } from "./AskTab";
import { WorkflowCard } from "./WorkflowCard";
import { StartWorkflow } from "./StartWorkflow";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export const dynamic = "force-dynamic";

/**
 * The project workspace — docs/ui-redesign/plan.html, "The project workspace".
 *
 * One project, three tabs: the workflows running against it (default), the
 * documents it holds, and a place to ask them questions. The tab is a SEARCH
 * PARAM and every tab is a link, so a URL names a view, the back button works,
 * and nothing about which tab is open lives in browser state.
 *
 * The attention model (`src/lib/workflow/attention.ts`) decides what a person
 * is WAITING ON; this page only lays the answer out in three bands, with the
 * one that needs a human first.
 */

const TABS = ["workflows", "documents", "ask"] as const;
type Tab = (typeof TABS)[number];

function asTab(v: string | undefined): Tab {
  return (TABS as readonly string[]).includes(v ?? "") ? (v as Tab) : "workflows";
}

/** Raw `projects.status` → chip. An unlisted value prints RAW (CLAUDE.md). */
const PROJECT_STATUS: Record<string, { labelKey: string; chip: string }> = {
  active:   { labelKey: "workspace.projectStatus.active",   chip: "k-chip-verify" },
  archived: { labelKey: "workspace.projectStatus.archived", chip: "k-chip-stale" },
};

/**
 * Contract value, in baht. `฿` is U+0E3F, inside the Thai block, so the
 * `no-thai-in-ui` guard stops on it — correctly, since that guard cannot tell
 * currency from language. Kept out of the JSX so the marker is on a plain line.
 */
function formatBaht(value: number | string | null): string {
  if (!value) return "";
  // guard-allow:no-thai-in-ui — U+0E3F BAHT SIGN, currency not language
  return ` · ฿${Number(value).toLocaleString("en-GB")}`;
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; page?: string; q?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = asTab(sp.tab);
  const supabase = await createClient();
  const t = await getT();

  /*
    RLS decides whether this row is visible. A project outside the caller's
    assignments returns no row and this 404s — the same answer a project that
    does not exist gives, on purpose.
  */
  const { data: project } = await supabase
    .from("projects")
    .select("id, name, slug, status, client_id, contract_value_thb")
    .eq("id", id)
    .maybeSingle();
  if (!project) notFound();

  const [{ data: client }, { count: docCount }, { data: counts }, { data: aiRows }] = await Promise.all([
    project.client_id
      ? supabase.from("clients").select("name").eq("id", project.client_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("project_id", id),
    /* Counted in SQL — PostgREST caps a row fetch at 1,000 (see DocumentsTab). */
    supabase.rpc("document_chunk_counts", { p_project_id: id }),
    supabase.from("ai_settings").select("component_id, model_id").in("component_id", ["factory_v2"]),
  ]);
  const totalDocuments = docCount ?? 0;
  const totalChunks = ((counts ?? []) as unknown as { chunks: number }[])
    .reduce((a, c) => a + Number(c.chunks), 0);

  /*
    The model a started workflow will run on is resolved HERE, from the org's
    `ai_settings`, exactly as `/factory-v2` does — so starting from the
    workspace and starting from the factory floor make the same choice.
  */
  const resolved = resolveModel("factory_v2", aiRows?.[0]?.model_id ?? null);
  const modelHeld = resolved?.readiness === "not_ready";

  const status = PROJECT_STATUS[project.status];
  const tabHref = (name: Tab) => (name === "workflows" ? `/projects/${id}` : `/projects/${id}?tab=${name}`);

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <Breadcrumbs
        ariaLabel={t("workspace.breadcrumbAria")}
        items={[{ href: "/projects", label: t("nav.projects") }, { label: project.name }]}
      />

      <header className="flex items-start justify-between gap-4 flex-wrap mt-3 mb-5">
        <div className="min-w-0">
          <EditProjectName projectId={id} name={project.name} slug={project.slug} />
          <p className="k-muted text-sm mt-1 flex items-center gap-2 flex-wrap">
            {/* Archived is STATED. A project that quietly still answers while
                "archived" is discovered in front of a client. */}
            <span className={`k-chip ${status?.chip ?? "k-chip-quiet"}`}>
              {status ? t(status.labelKey) : project.status}
            </span>
            <span>
              {client?.name ? `${client.name} · ` : ""}
              <span className="k-mono">{project.slug}</span>
              {formatBaht(project.contract_value_thb)}
            </span>
          </p>
        </div>
        <div className="shrink-0">
          <ProjectActions
            projectId={id}
            projectName={project.name}
            status={project.status}
            documentCount={totalDocuments}
            chunkCount={totalChunks}
          />
        </div>
      </header>

      {/* --- tabs: links, not state --------------------------------------- */}
      <div role="tablist" aria-label={t("workspace.tabsAria")} className="flex gap-1 mb-6 border-b" style={{ borderColor: "var(--line)" }}>
        {TABS.map((name) => {
          const active = name === tab;
          const label = name === "documents"
            ? t("workspace.tab.documents", { count: totalDocuments.toLocaleString("en-GB") })
            : t(`workspace.tab.${name}`);
          return (
            <Link
              key={name}
              role="tab"
              aria-selected={active}
              aria-current={active ? "page" : undefined}
              href={tabHref(name)}
              className={`px-3 py-2 text-sm -mb-px ${active ? "font-bold" : "k-muted hover:underline"}`}
              style={active ? { borderBottom: "2px solid var(--ink)" } : undefined}
            >
              {label}
            </Link>
          );
        })}
      </div>

      {tab === "workflows" && (
        <WorkflowsTab
          projectId={id}
          defaultModelId={modelHeld ? null : (resolved?.model.id ?? null)}
          modelHoldReason={modelHeld ? (resolved?.holdReason ?? null) : null}
        />
      )}
      {tab === "documents" && <DocumentsTab id={id} pageParam={sp.page} qParam={sp.q} />}
      {tab === "ask" && <AskTab projectId={id} projectName={project.name} clientName={client?.name ?? null} />}
    </div>
  );
}

/**
 * Three bands, in the order a person should read them. A band with nothing in
 * it is not drawn: an empty "WAITING ON YOU" heading would be read as "nothing
 * is waiting", which is a claim, and the page should make it only by omission.
 */
async function WorkflowsTab({
  projectId,
  defaultModelId,
  modelHoldReason,
}: {
  projectId: string;
  defaultModelId: string | null;
  modelHoldReason: string | null;
}) {
  const supabase = await createClient();
  const t = await getT();
  const [list, { data: chainRows }] = await Promise.all([
    loadProjectWorkflows(supabase, projectId),
    /*
      CHAINS BELONG TO THE PROJECT — #91 (Company → Projects → Workflows):
      a chain is several workflows walked in order against THIS project, so
      the workspace lists it beside them. RLS scopes the read; a chain the
      caller cannot see is not in the list. The chain pages themselves stay
      where CHAINS.md §14 put them (under /factory/[orgSlug]) — the
      workspace is the way IN, not a second copy of them.
    */
    supabase
      .from("run_chains")
      .select("id, org_id, status, output_name, prompt, plan_lines, spend_usd, budget_usd")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);
  const groups = groupByState(list);
  const chains = (chainRows ?? []) as {
    id: string; org_id: string; status: string; output_name: string | null; prompt: string;
    plan_lines: string[] | null; spend_usd: number; budget_usd: number;
  }[];
  /*
    `karant_whoami()` carries no slug (org/current.ts says why), and the chain
    pages live under /factory/[orgSlug]. One lookup, only when there is a
    chain to link to; every chain in a project shares one org.
  */
  let orgSlug: string | null = null;
  if (chains.length > 0) {
    const { data: orgRow } = await supabase
      .from("orgs").select("slug").eq("id", chains[0].org_id).maybeSingle();
    orgSlug = (orgRow?.slug as string | undefined) ?? null;
  }
  const CHAIN_STATUS_KEY: Record<string, string> = {
    planning: "chains.status.planning", running: "chains.status.running",
    blocked: "chains.status.blocked", done: "chains.status.done",
    failed: "chains.status.failed", abandoned: "chains.status.abandoned",
  };

  const bands: { key: string; items: typeof list }[] = [
    { key: "waiting", items: groups.waiting },
    { key: "in_progress", items: groups.in_progress },
    /* Stopped sits with completed — it is over either way; the chip says which. */
    { key: "completed", items: [...groups.completed, ...groups.stopped].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) },
  ];

  const lines = WORKFLOW_TYPES.map((w) => w.id);

  return (
    <div className="space-y-8">
      {list.length === 0 && (
        <p className="k-muted text-sm max-w-2xl">{t("workspace.noWorkflows")}</p>
      )}
      {bands.filter((b) => b.items.length > 0).map((b) => (
        <section key={b.key} aria-labelledby={`band-${b.key}`}>
          <h2 id={`band-${b.key}`} className="text-xs font-bold uppercase tracking-wide k-muted mb-2">
            {t(`workspace.band.${b.key}`)}
          </h2>
          <ul className="space-y-2">
            {b.items.map((w) => (
              <li key={w.runId}>
                <WorkflowCard summary={w} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <StartWorkflow
        projectId={projectId}
        lines={lines}
        defaultModelId={defaultModelId}
        modelHoldReason={modelHoldReason}
      />

      {/* --- chains: several workflows, walked in order, against this project --- */}
      <section aria-labelledby="band-chains">
        <h2 id="band-chains" className="text-xs font-bold uppercase tracking-wide k-muted mb-2">
          {t("workspace.band.chains")}
        </h2>
        {chains.length === 0 && (
          <p className="k-muted text-sm">{t("workspace.noChains")}</p>
        )}
        <ul className="space-y-2">
          {orgSlug !== null && chains.map((c) => {
            const statusKey = CHAIN_STATUS_KEY[c.status];
            return (
              <li key={c.id}>
                <Link
                  href={`/factory/${orgSlug}/chains/${c.id}`}
                  className="k-card block px-4 py-3 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-sm font-medium truncate max-w-[60%]">
                      {c.output_name || c.prompt.slice(0, 80)}
                    </span>
                    <span className="flex items-center gap-2 text-xs k-muted">
                      {/* An unlisted status prints RAW — an unknown value is a
                          schema change, not a wording problem. */}
                      <span className="k-chip k-chip-quiet">{statusKey ? t(statusKey) : c.status}</span>
                      <span className="k-mono k-tabular">${"" + Number(c.spend_usd).toFixed(2)} / ${"" + Number(c.budget_usd).toFixed(0)}</span>
                    </span>
                  </div>
                  {(c.plan_lines?.length ?? 0) > 0 && (
                    <p className="k-mono text-[11px] k-muted mt-1 truncate">
                      {(c.plan_lines ?? []).join(" → ")}
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-3">
          {/*
            THE PROJECT TRAVELS WITH THE LINK, the same way `/upload?project=`
            carries it out of the Documents tab.

            Without it `/chains/new` defaulted to `projects[0]` — the
            alphabetically first project this person can see, not the one they
            are standing in. Nothing on that screen says the choice was made for
            them, so a chain started from project B could plan, quote and spend
            against project A's corpus. Preselecting the wrong thing is worse
            than asking, because it looks answered.
          */}
          <Link href={`/chains/new?project=${projectId}`} className="k-btn px-4 py-2 text-sm inline-block">
            {t("workspace.startChain")}
          </Link>
        </div>
      </section>
    </div>
  );
}
