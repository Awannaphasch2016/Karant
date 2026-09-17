import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { resolveModel } from "@/lib/ai/catalogue";
import { EditProjectName } from "../EditProjectName";
import { DocumentsTab } from "./DocumentsTab";
import { AskTab } from "./AskTab";
import { OverviewTab } from "./OverviewTab";
import { ProjectMenu } from "./ProjectMenu";
import { loadDocumentHealth } from "./document-health";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export const dynamic = "force-dynamic";

/**
 * The project workspace — docs/ui-redesign/plan.html, "The project workspace".
 *
 * One project, three tabs: an Overview of where it stands and what is running
 * (default), the documents it holds, and a place to ask them questions. The tab
 * is a SEARCH PARAM and every tab is a link, so a URL names a view, the back
 * button works, and nothing about which tab is open lives in browser state.
 *
 * REDESIGNED 2026-09-15, because the page did not tell a person what to do. It
 * opened on "Workflows" even for an empty project, listed every step of a chain
 * twice, put two unexplained ways to start work at opposite ends of the page,
 * gave Archive and Delete the header, and showed pipeline codes on the Documents
 * tab. `?tab=workflows` still resolves — to the Overview that replaced it — so
 * no link written before today breaks.
 */

const TABS = ["overview", "documents", "ask"] as const;
type Tab = (typeof TABS)[number];

function asTab(v: string | undefined): Tab {
  if (v === "workflows") return "overview";
  return (TABS as readonly string[]).includes(v ?? "") ? (v as Tab) : "overview";
}

/**
 * Contract value, in baht. `฿` is U+0E3F, inside the Thai block, so the
 * `no-thai-in-ui` guard stops on it — correctly, since that guard cannot tell
 * currency from language. Kept out of the JSX so the marker is on a plain line.
 */
function formatBaht(value: number | string | null): string {
  if (!value) return "";
  // guard-allow:no-thai-in-ui — U+0E3F BAHT SIGN, currency not language
  return `฿${Number(value).toLocaleString("en-GB")}`;
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; page?: string; q?: string; view?: string }>;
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

  const [{ data: client }, health, { data: aiRows }] = await Promise.all([
    project.client_id
      ? supabase.from("clients").select("name").eq("id", project.client_id).maybeSingle()
      : Promise.resolve({ data: null }),
    loadDocumentHealth(supabase, id),
    supabase.from("ai_settings").select("component_id, model_id").in("component_id", ["factory_v2"]),
  ]);

  /*
    The model a started workflow will run on is resolved HERE, from the org's
    `ai_settings`, exactly as `/factory-v2` does — so starting from the
    workspace and starting from the factory floor make the same choice.
  */
  const resolved = resolveModel("factory_v2", aiRows?.[0]?.model_id ?? null);
  const modelHeld = resolved?.readiness === "not_ready";

  const tabHref = (name: Tab) => (name === "overview" ? `/projects/${id}` : `/projects/${id}?tab=${name}`);
  const meta = [client?.name, project.slug, formatBaht(project.contract_value_thb)].filter(Boolean);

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
            {/*
              Archived is STATED. A project that quietly still answers while
              "archived" is discovered in front of a client. Active is the normal
              case and says nothing; an unlisted status prints RAW.
            */}
            {project.status !== "active" && (
              <span className={`k-chip ${project.status === "archived" ? "k-chip-stale" : "k-chip-quiet"}`}>
                {project.status === "archived" ? t("workspace.projectStatus.archived") : project.status}
              </span>
            )}
            {meta.map((m, i) => (
              <span key={i} className="inline-flex items-center gap-2">
                {i > 0 && <span aria-hidden="true">·</span>}
                <span className={m === project.slug ? "k-mono" : undefined}>{m}</span>
              </span>
            ))}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Link href={`/projects/${id}?tab=ask`} className="k-btn-ghost text-sm px-4 py-2">
            {t("workspace.actions.ask")}
          </Link>
          {/*
            GHOST, not primary. The step strip hands the one green button to
            whichever step is the person's move — on a new project that is
            "Add documents" — and a permanently green "Start work" up here
            competed with it and pointed the wrong way.
          */}
          <Link href={`/projects/${id}#start-work`} className="k-btn-ghost text-sm px-4 py-2">
            {t("workspace.actions.start")}
          </Link>
          <ProjectMenu
            projectId={id}
            projectName={project.name}
            status={project.status}
            documentCount={health.totalDocuments}
            chunkCount={health.totalChunks}
          />
        </div>
      </header>

      {/*
        --- tabs: links, not state -------------------------------------------
        A <nav> of links with aria-current, not role="tablist". These navigate;
        a tablist promises panels, aria-controls and arrow keys that were never
        there, and stops the links being announced as links.
      */}
      <nav aria-label={t("workspace.tabsAria")} className="flex gap-1 mb-6 border-b" style={{ borderColor: "var(--line)" }}>
        {TABS.map((name) => {
          const active = name === tab;
          const label = name === "documents"
            ? t("workspace.tab.documents", { count: health.totalDocuments.toLocaleString("en-GB") })
            : t(`workspace.tab.${name}`);
          return (
            <Link
              key={name}
              aria-current={active ? "page" : undefined}
              href={tabHref(name)}
              className={`px-3 py-2 text-sm -mb-px whitespace-nowrap ${active ? "font-bold" : "k-muted hover:underline"}`}
              style={active ? { borderBottom: "2px solid var(--text)" } : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      {tab === "overview" && (
        <OverviewTab
          projectId={id}
          health={health}
          view={sp.view === "finished" ? "finished" : "active"}
          defaultModelId={modelHeld ? null : (resolved?.model.id ?? null)}
          modelHoldReason={modelHeld ? (resolved?.holdReason ?? null) : null}
        />
      )}
      {tab === "documents" && <DocumentsTab id={id} health={health} pageParam={sp.page} qParam={sp.q} />}
      {tab === "ask" && <AskTab projectId={id} projectName={project.name} clientName={client?.name ?? null} />}
    </div>
  );
}
