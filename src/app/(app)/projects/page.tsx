import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getT } from "@/lib/i18n/dictionary";
import { canCreateProject, seesWholeOrg } from "@/lib/auth/clearance";
import { NewProjectForm, type ClientOption } from "./NewProjectForm";
import { ProjectSearch } from "./ProjectSearch";
import { ProjectActions } from "./ProjectActions";

export const dynamic = "force-dynamic";

/**
 * Bound on how many projects this page renders. An org with more than this has
 * outgrown a flat list and needs search — which is S6, not S1. The page says so
 * on screen rather than silently showing a truncated list.
 */
const PROJECT_LIMIT = 50;

/** Missing filenames listed inline before collapsing to "+N". */
const MISSING_FILES_SHOWN = 3;

const STATUS: Record<string, { label: string; chip: string }> = {
  bidding:  { label: "Bidding",   chip: "k-chip-quiet" },
  active:   { label: "Active",    chip: "k-chip-verify" },
  warranty: { label: "Warranty",  chip: "k-chip-ink" },
  closed:   { label: "Closed",    chip: "k-chip-quiet" },
  archived: { label: "Archived",  chip: "k-chip-quiet" },
};

/** `reason` values returned by `check_coverage`. Kept in sync with `0002_search.sql`. */
const COVERAGE_REASON: Record<string, string> = {
  no_documents: "No documents yet",
  no_commercial_documents_uploaded:
    "No commercial documents (TOR / contract / SOW / cost sheet)",
  commercial_documents_not_ready: "Commercial documents still processing",
  ok: "Ready for commercial questions",
};

type Coverage = {
  ready: boolean;
  reason: string;
  missing_files: string[];
  docs_total: number;
  docs_embedded: number;
  critical_total: number;
  critical_embedded: number;
  fragments: string[];
};

/**
 * Sanitise a filter value before it reaches PostgREST's `or=` DSL.
 *
 * That parameter is parsed, not bound: a comma separates conditions and
 * parentheses group them, so a project called "Acme (Phase 2), Ltd" typed into
 * the box would be read as filter SYNTAX rather than as text. The result is not
 * a leak — RLS still decides every row — but it is a 400 or a silently wrong
 * result set, and a search that fails on the punctuation real project names
 * contain is a search nobody trusts.
 *
 * `%` and `_` go too: they are LIKE wildcards, and every slug here has a
 * hyphen-free underscore-heavy sibling in the document list where that matters.
 */
function safeFilter(raw: string): string {
  return raw.replace(/[,()%_\\*]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q: qParam } = await searchParams;
  const query = safeFilter(qParam ?? "");
  const t = await getT();
  const supabase = await createClient();

  /* Row zero until 2026-08-06 — see src/lib/org/config.ts. */
  const { current: me } = await getCurrentOrg();

  // The layout already redirects when this is missing. Guarding again rather
  // than asserting: a page that throws on a null row is a 500 where a sentence
  // would do.
  if (!me) {
    return (
      <Shell>
        <p className="k-muted text-sm">{t("projects.noOrg")}</p>
      </Shell>
    );
  }

  const canCreate = canCreateProject(me.clearance);

  const [{ data: projects, error: projectsError }, { data: clients }] = await Promise.all([
    /*
      Filtered in SQL, over every project this user can see — not over the slice
      the page renders. Matching the SLUG as well as the name matters here: the
      names are Thai and the slugs are Latin, so someone without a Thai keyboard
      can still find a project by typing part of its slug.
    */
    (query
      ? supabase
          .from("projects")
          .select("id, name, slug, status, client_id, contract_value_thb, created_at")
          .or(`name.ilike.%${query}%,slug.ilike.%${query}%`)
      : supabase
          .from("projects")
          .select("id, name, slug, status, client_id, contract_value_thb, created_at")
    )
      /*
        SCOPED TO ONE ORG, and it was not before. RLS limits these to projects
        the reader may see, so the unfiltered list was never a leak — it was
        every org's projects on one page, counted against one PROJECT_LIMIT,
        so a second org could push the first's projects off the end of the list.
      */
      .eq("org_id", me.org_id)
      .order("created_at", { ascending: false })
      .limit(PROJECT_LIMIT + 1),
    supabase.from("clients").select("id, name").eq("org_id", me.org_id).order("name"),
  ]);

  if (projectsError) {
    return (
      <Shell>
        <p className="text-sm" style={{ color: "var(--crit)" }}>
          Could not load projects: {projectsError.message}
        </p>
      </Shell>
    );
  }

  const rows = projects ?? [];
  const truncated = rows.length > PROJECT_LIMIT;
  const visible = truncated ? rows.slice(0, PROJECT_LIMIT) : rows;

  const clientName = new Map((clients ?? []).map((c) => [c.id, c.name]));

  /*
    One check_coverage() per project, issued concurrently and bounded by
    PROJECT_LIMIT. It is an N+1 and it is deliberate: the alternative is a new
    aggregate function in a migration, and 0001–0005 are frozen. If this shows
    up in a trace, the fix is a coverage view in a later migration, not a
    client-side count that would disagree with the answer path's own gate.
  */
  const coverage = new Map<string, Coverage>();
  await Promise.all(
    visible.map(async (p) => {
      const { data } = await supabase.rpc("check_coverage", { p_project_id: p.id });
      const row = (data as Coverage[] | null)?.[0];
      if (row) coverage.set(p.id, row);
    }),
  );

  const clientOptions: ClientOption[] = (clients ?? []).map((c) => ({ id: c.id, name: c.name }));

  return (
    <Shell>
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <h1 className="text-2xl font-bold">{t("projects.title")}</h1>
          <p className="k-muted text-sm mt-1 max-w-2xl">
            {t("projects.visible", {
              org: me.org_name,
              count: visible.length.toLocaleString("en-GB"),
            })}
            {seesWholeOrg(me.clearance)
              ? t("projects.wholeOrg")
              : t("projects.assignedOnly")}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <ProjectSearch total={visible.length} />
          {canCreate && <NewProjectForm clients={clientOptions} />}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="k-card p-6">
          <p className="font-medium text-sm mb-1">
            {query ? t("projects.noMatch", { query }) : t("projects.noneTitle")}
          </p>
          {/*
            A FILTER THAT MATCHED NOTHING IS NOT AN EMPTY ORGANISATION.

            Both states shared one second line, so searching for a project that
            exists under a different spelling answered "Create the first
            project, then upload documents into it" — advice for somebody with
            no projects, given to somebody looking at a filtered list of the
            ones they have. The hint that belongs here is the one `ProjectSearch`
            documents and the screen never said: the filter matches the SLUG
            too, which is how a person who cannot type Thai finds `ทุ่นทะเล`.
          */}
          <p className="k-muted text-sm">
            {query
              ? t("projects.noMatchHint")
              : canCreate
                ? t("projects.noneCanCreate")
                : t("projects.noneCannotCreate")}
          </p>
          {/* An empty screen is an invitation to act, and clearing a filter you
              cannot see the effect of is the act this one needs. */}
          {query && (
            <Link className="k-btn-ghost text-xs px-3 py-1.5 inline-block mt-3" href="/projects">
              {t("projects.clearFilter")}
            </Link>
          )}
        </div>
      ) : (
        <div className="k-card k-scroll-x">
          <table className="w-full text-sm min-w-[44rem]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("projects.columns.project")}</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("projects.columns.client")}</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("projects.columns.status")}</th>
                <th className="text-right px-3 sm:px-4 py-3 font-medium">{t("projects.columns.documents")}</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("projects.columns.readiness")}</th>
                {/*
                  No header text — the column holds verbs, and a label above it
                  would read as though the table were about deleting.
                */}
                <th className="px-2 sm:px-3 py-3 font-medium">
                  <span className="sr-only">{t("projects.columns.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const cov = coverage.get(p.id);
                const status = STATUS[p.status] ?? { label: p.status, chip: "k-chip-quiet" };
                return (
                  <tr key={p.id} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="px-3 sm:px-4 py-3">
                      {/*
                        The way into a project. Until now the list was a dead
                        end: it told you a project was not ready and gave you
                        nowhere to find out why.
                      */}
                      <Link href={`/projects/${p.id}`} className="font-medium hover:underline break-words">
                        {p.name}
                      </Link>
                      <div className="k-mono text-[11px] k-muted">{p.slug}</div>
                    </td>
                    <td className="px-3 sm:px-4 py-3">{clientName.get(p.client_id) ?? "—"}</td>
                    <td className="px-3 sm:px-4 py-3">
                      <span className={`k-chip ${status.chip}`}>{status.label}</span>
                    </td>
                    <td className="px-3 sm:px-4 py-3 text-right k-tabular">
                      {cov ? `${cov.docs_embedded} / ${cov.docs_total}` : "—"}
                    </td>
                    <td className="px-3 sm:px-4 py-3">
                      {cov ? <CoverageCell cov={cov} /> : <span className="k-muted">—</span>}
                    </td>
                    <td className="px-2 sm:px-3 py-3 text-right whitespace-nowrap">
                      {/*
                        `chunkCount` is omitted rather than guessed. This page
                        knows how many DOCUMENTS a project holds — the coverage
                        row says so — and nothing about its chunks. A delete
                        confirmation that invents a number is worse than one
                        that names only what it can stand behind.
                      */}
                      <ProjectActions
                        compact
                        projectId={p.id}
                        projectName={p.name}
                        status={p.status}
                        documentCount={cov ? Number(cov.docs_total) : 0}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {truncated && (
        <p className="k-muted text-xs mt-3">
          Showing the {PROJECT_LIMIT} most recent projects only — this organisation has
          more. Project search lands in S6.
        </p>
      )}
    </Shell>
  );
}

/**
 * `ready === false` is the state the whole product exists to make visible.
 * It must never be rendered as a neutral "0 documents" — a project with no
 * contract indexed will happily answer a contract question wrongly.
 */
function CoverageCell({ cov }: { cov: Coverage }) {
  const label = COVERAGE_REASON[cov.reason] ?? cov.reason;

  if (cov.ready && cov.reason === "ok") {
    return <span className="k-chip k-chip-verify">{label}</span>;
  }

  return (
    <div className="flex flex-col gap-1">
      <span className={`k-chip ${cov.reason === "no_documents" ? "k-chip-quiet" : "k-chip-crit"}`}>
        {label}
      </span>
      {cov.missing_files.length > 0 && (
        <span className="k-mono text-[11px] k-muted">
          Missing: {cov.missing_files.slice(0, MISSING_FILES_SHOWN).join(", ")}
          {cov.missing_files.length > MISSING_FILES_SHOWN && ` +${cov.missing_files.length - MISSING_FILES_SHOWN}`}
        </span>
      )}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">{children}</div>;
}
