import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { canCreateProject, seesWholeOrg } from "@/lib/auth/clearance";
import { NewProjectForm, type ClientOption } from "./NewProjectForm";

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

export default async function ProjectsPage() {
  const supabase = await createClient();

  const { data: whoami } = await supabase.rpc("karant_whoami");
  const me = whoami?.[0];

  // The layout already redirects when this is missing. Guarding again rather
  // than asserting: a page that throws on a null row is a 500 where a sentence
  // would do.
  if (!me) {
    return (
      <Shell>
        <p className="k-muted text-sm">This account does not belong to an organisation yet.</p>
      </Shell>
    );
  }

  const canCreate = canCreateProject(me.clearance);

  const [{ data: projects, error: projectsError }, { data: clients }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, slug, status, client_id, contract_value_thb, created_at")
      .order("created_at", { ascending: false })
      .limit(PROJECT_LIMIT + 1),
    supabase.from("clients").select("id, name").order("name"),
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
          <h1 className="text-2xl font-bold">Projects</h1>
          <p className="k-muted text-sm mt-1">
            {me.org_name} · {visible.length.toLocaleString("en-GB")} visible
            {seesWholeOrg(me.clearance)
              ? " (the whole organisation)"
              : " (only what you are assigned to)"}
          </p>
        </div>
        {canCreate && <NewProjectForm clients={clientOptions} />}
      </div>

      {visible.length === 0 ? (
        <div className="k-card p-6">
          <p className="font-medium text-sm mb-1">No projects yet</p>
          <p className="k-muted text-sm">
            {canCreate
              ? "Create the first project, then upload documents into it."
              : "You are not assigned to any project yet. Ask an organisation admin."}
          </p>
        </div>
      ) : (
        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[44rem]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-left px-3 sm:px-4 py-3 font-medium">Project</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">Client</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">Status</th>
                <th className="text-right px-3 sm:px-4 py-3 font-medium">Documents</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">Corpus readiness</th>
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
  return <div className="p-4 sm:p-6 lg:p-10 max-w-6xl mx-auto w-full">{children}</div>;
}
