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
    <div className="p-4 sm:p-6 lg:p-10 max-w-6xl mx-auto w-full">
      <nav aria-label={t("workspace.breadcrumbAria")} className="k-muted text-sm">
        <Link href="/projects" className="hover:underline">{t("nav.projects")}</Link>
        <span aria-hidden="true"> › </span>
        <span>{project.name}</span>
      </nav>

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
  const list = await loadProjectWorkflows(supabase, projectId);
  const groups = groupByState(list);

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
        <p className="k-muted text-sm">{t("workspace.noWorkflows")}</p>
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
    </div>
  );
}
