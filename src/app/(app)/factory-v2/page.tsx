import Link from "next/link";
import { getT } from "@/lib/i18n/dictionary";
import { getCurrentOrg } from "@/lib/org/current";
import { createClient } from "@/lib/supabase/server";
import { COMPONENTS_BY_ID, modelsFor, resolveModel, isClaudeModel } from "@/lib/ai/catalogue";
import { downloadUrl } from "@/lib/factory/engine";
import { WORKFLOW_TYPES, workflowLabelKey } from "@/lib/factory/v2-model";
import { ARCHIVE_MEDIA_TYPE } from "@/lib/factory/formats";
import { FactoryV2 } from "./FactoryV2";

export const dynamic = "force-dynamic";

/**
 * Factory V2 — the Grand Unified Human Work Model, walkable.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS PAGE HAS NO CLEARANCE CHECK AND NO QUERY
 * ---------------------------------------------------------------------------
 *
 * It reads nothing and writes nothing. There is no row to scope, so there is
 * nothing for RLS to narrow and nothing a role could reveal — the model is a
 * compile-time constant in `src/lib/factory/v2-model.ts`.
 *
 * The org is read only to print which organisation the reader is looking at, so
 * the header matches every other page. If that lookup fails the page still
 * renders, because nothing on it depends on the answer.
 *
 * ---------------------------------------------------------------------------
 * IT SAYS IT STORED NOTHING, ABOVE THE FOLD
 * ---------------------------------------------------------------------------
 *
 * A page that walks a workflow and shows a completion card looks exactly like a
 * page that ran one. Somebody will demo this to a client. So the notice sits at
 * the top rather than in a footer nobody scrolls to.
 */
/**
 * Ten.
 *
 * It was thirty, matching `/projects/[id]`, and the pager consequently rendered
 * NOTHING: this organisation has 27 runs, so there was one page, and
 * `pageCount > 1` hid the control. The list then looked complete without ever
 * saying it was — which is the same question a truncated list raises, arrived
 * at from the other direction.
 *
 * A run is a much heavier row than a document — a brief, a status, a spend, a
 * timestamp and two buttons — so ten of them is already a long page. Different
 * from `/projects/[id]` on purpose, and the reason is written here rather than
 * left as an unexplained discrepancy between two files.
 */
const PAGE_SIZE = 10;

/** `runs.status` from 0001. These three mean the run is over. */
const TERMINAL = new Set(["done", "failed", "abandoned"]);

export default async function FactoryV2Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  /* A junk page number is clamped rather than 404'd: the parameter is a
     position in a list, not an identity, and there is always a page 1. */
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const t = await getT();
  const { current: me } = await getCurrentOrg();
  const supabase = await createClient();

  /*
    Only the projects RLS already lets this person see. No `org_id` filter and
    no clearance test here — `visible_project_ids()` decides it in the database,
    and a second copy of that rule in TypeScript would be the one that drifts.
  */
  const { data: projectRows } = await supabase
    .from("projects")
    .select("id, name, status")
    .order("name");

  /*
    THE SAME SOURCE /admin USES, not a second list.

    `ai_settings` holds the org's choice per component and `resolveModel` falls
    back to the catalogue default, so what this page offers is exactly what
    "Which AI runs at each step" offers. A hard-coded model list here would be a
    second place a model id lives, and catalogue.ts says there is no third place.
  */
  const { data: aiRows } = await supabase
    .from("ai_settings")
    .select("component_id, model_id")
    .in("component_id", ["factory_v2"]);

  /*
    EARLIER RUNS.

    Scoped by RLS on `runs` — `project_id = any(visible_project_ids())` — so
    this is "runs I can see", not "runs in my org", and there is no second copy
    of that rule here to drift from the first.

    The embed is HINTED with the constraint name. 0047 gave workflow_artifacts
    TWO foreign keys to runs — `run_id` and the composite `(org_id, run_id)` —
    and PostgREST refuses to guess between them. The generated types caught it;
    without them it would have been a runtime error on a page that typechecks.

    Only the ten V2 lines. EVERY run, including ones with nothing to download —
    a run that died before Execute is often the one somebody wants to look at,
    and hiding it made the failures invisible while the successes accumulated.
    What changes for those is the button, not their presence.

    Paged rather than capped. It was `.limit(25)` with no pager, so run 26 was
    unreachable from this page and nothing said a limit had been applied — the
    list simply looked complete. `count: "exact"` is what lets the pager say how
    many there really are.
  */
  const V2_LINES = WORKFLOW_TYPES.map((w) => w.id);
  const { data: historyRows, count: runCount } = await supabase
    .from("runs")
    .select(
      "id, workflow_row, prompt, status, spend_usd, created_at, chain_id, orgs(slug), workflow_artifacts!workflow_artifacts_run_id_fkey(filename, r2_key, byte_size, stage)",
      { count: "exact" },
    )
    .in("workflow_row", V2_LINES)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const history = (historyRows ?? []).map((r) => {
    const arts = (r.workflow_artifacts ?? []) as {
      filename: string; r2_key: string; byte_size: number; stage: number;
    }[];
    const archive = arts.find((a) => a.stage === 7);
    return {
      id: r.id as string,
      line: r.workflow_row as string,
      lineLabelKey: workflowLabelKey(r.workflow_row as string),
      prompt: (r.prompt as string) ?? "",
      status: r.status as string,
      spend: Number(r.spend_usd ?? 0),
      createdAt: r.created_at as string,
      /* For the canonical address. Mapped field by field like everything else
         here — `retrieve.ts` shipped `as X[]` over a shape the function never
         returned, and nothing said so for months. */
      orgSlug: (r.orgs as { slug?: string } | null)?.slug ?? null,
      chainId: (r.chain_id as string | null) ?? null,
      fileCount: arts.filter((a) => a.stage === 4).length,
      /* Signed here, on the server. A key is not a capability — the URL is, and
         it expires. */
      archive: archive
        ? {
            filename: archive.filename,
            bytes: Number(archive.byte_size),
            url: downloadUrl(archive.r2_key, archive.filename, ARCHIVE_MEDIA_TYPE),
          }
        : null,
    };
  });

  const totalRuns = runCount ?? history.length;
  const pageCount = Math.max(1, Math.ceil(totalRuns / PAGE_SIZE));
  const firstNumber = (page - 1) * PAGE_SIZE + 1;
  const pageHref = (n: number) => (n <= 1 ? "/factory-v2" : `/factory-v2?page=${n}`);

  const resolved = resolveModel("factory_v2", aiRows?.[0]?.model_id ?? null);
  const component = COMPONENTS_BY_ID.get("factory_v2");
  const modelOptions = modelsFor("factory_v2")
    .filter((m) => m.readiness !== "not_ready" && !component?.heldModels?.[m.id])
    /* `isClaude` is computed HERE, from the catalogue row, so the browser never
       has to pattern-match a model id. The checkbox it gates is a per-model
       affordance and the rule for it lives in exactly one place. */
    .map((m) => ({ id: m.id, label: m.label, isClaude: isClaudeModel(m) }));

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <header className="mb-5">
        <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
          {(me?.org_name as string) ?? t("factoryV2.eyebrow")}
        </div>
        <h1 className="text-2xl font-bold mt-1">{t("factoryV2.title")}</h1>
        <p className="k-muted text-sm max-w-3xl mt-2 leading-relaxed">{t("factoryV2.lede")}</p>
      </header>

      <div
        className="text-xs px-3 py-2.5 rounded mb-6 leading-relaxed"
        style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
      >
        {t("factoryV2.notRun")}
      </div>

      <FactoryV2
        projects={(projectRows ?? []).map((p) => ({
          id: p.id as string,
          name: p.name as string,
          status: p.status as string,
        }))}
        models={modelOptions}
        defaultModelId={resolved?.model.id ?? null}
        modelHoldReason={resolved?.readiness === "not_ready" ? (resolved.holdReason ?? null) : null}
      />

      {/* --- earlier runs -------------------------------------------------- */}
      <section className="mt-10">
        <h2 className="text-sm font-bold mb-1">{t("factoryV2.historyHeading")}</h2>
        <p className="k-muted text-sm mb-3 leading-relaxed max-w-3xl">{t("factoryV2.historyLede")}</p>
        {history.length === 0 ? (
          <p className="k-card p-4 text-sm k-muted">{t("factoryV2.historyEmpty")}</p>
        ) : (
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.id} className="k-card p-3.5 flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">{t(h.lineLabelKey)}</span>
                    <span className="k-chip k-chip-quiet">{h.status}</span>
                    {h.fileCount > 0 && (
                      <span className="k-chip">{t("factoryV2.filesStored", { n: h.fileCount })}</span>
                    )}
                    {h.spend > 0 && (
                      <span className="k-chip">{t("factoryV2.spend", { usd: h.spend.toFixed(4) })}</span>
                    )}
                  </div>
                  <p className="k-muted text-xs mt-1 leading-relaxed break-words">{h.prompt}</p>
                  <p className="k-muted text-[11px] mt-1 k-tabular">
                    {new Date(h.createdAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                </div>
                <span className="flex items-center gap-2 shrink-0">
                  {/*
                    EVERY run opens. The same href, and the page decides what to
                    render from the status — a live run resumes, a finished one
                    reads back. Deciding it here as well would put the rule in
                    two places, and the two would disagree the first time a
                    status was added.

                    Only the LABEL differs, because "Resume" on a run that ended
                    a week ago promises something that will not happen.
                  */}
                  {/* The canonical address — `/factory/<org>/v2/<run>`. The org-less shape
                      still resolves (it redirects) but a list hands out the real URL,
                      or every link copied off this page is the legacy one. */}
                  <Link
                    href={h.orgSlug
                      ? (h.chainId
                          ? `/factory/${h.orgSlug}/chains/${h.chainId}/${h.id}`
                          : `/factory/${h.orgSlug}/v2/${h.id}`)
                      : `/factory-v2/${h.id}`}
                    className="k-btn text-xs px-3 py-1.5"
                  >
                    {t(TERMINAL.has(h.status) ? "factoryV2.viewRun" : "factoryV2.resume")}
                  </Link>
                  {h.archive ? (
                    <a href={h.archive.url} className="k-btn-ghost text-xs px-3 py-1.5">
                      {t("factoryV2.downloadRepo")}
                    </a>
                  ) : (
                    <span className="k-chip k-chip-quiet">{t("factoryV2.historyNoFiles")}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        {/* --- pager ------------------------------------------------------- */}
        {pageCount > 1 && (
          <nav
            className="flex items-center justify-between gap-3 flex-wrap mt-4"
            aria-label={t("factoryV2.pager.aria")}
          >
            <p className="k-muted text-xs k-tabular">
              {t("factoryV2.pager.range", {
                from: firstNumber.toLocaleString("en-GB"),
                to: Math.min(page * PAGE_SIZE, totalRuns).toLocaleString("en-GB"),
                total: totalRuns.toLocaleString("en-GB"),
              })}
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {page > 1 ? (
                <Link href={pageHref(page - 1)} className="k-btn-ghost text-xs px-3 py-1.5">
                  {t("factoryV2.pager.previous")}
                </Link>
              ) : (
                <span className="k-btn-ghost text-xs px-3 py-1.5 opacity-40">
                  {t("factoryV2.pager.previous")}
                </span>
              )}
              <span className="k-muted text-xs k-tabular px-1">
                {t("factoryV2.pager.page", { page, total: pageCount })}
              </span>
              {page < pageCount ? (
                <Link href={pageHref(page + 1)} className="k-btn-ghost text-xs px-3 py-1.5">
                  {t("factoryV2.pager.next")}
                </Link>
              ) : (
                <span className="k-btn-ghost text-xs px-3 py-1.5 opacity-40">
                  {t("factoryV2.pager.next")}
                </span>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
