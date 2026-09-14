/**
 * ONE LINE of a chain — the page that did not exist.
 *
 * A chain walks up to ten workflows and each is a `runs` row, but the
 * only way to look at one was `/chains/[chainId]`, which renders every line's
 * stations inline. So a person could reach a chain and never reach a LINE: no
 * address to bookmark, nothing to send to a colleague, no way back to the third
 * line of a four-line chain except scrolling past the other three.
 *
 * -----------------------------------------------------------------------------
 * WHY IT IS `[runId]` AND NOT `[lineIndex]`
 * -----------------------------------------------------------------------------
 *
 * `/chains/<id>/2` would be the obvious address and it is the wrong one. The
 * index is a position in `plan_lines`, and a plan can be re-proposed while the
 * chain is still `planning` — `api/chains/propose` rewrites `plan_lines`
 * wholesale. An index bookmarked before that points at a different line
 * afterwards, silently, and the page would render happily.
 *
 * A run id names the thing itself. It is also what `run_events` and
 * `usage_ledger` key on, so every fact this page shows agrees with the address.
 *
 * -----------------------------------------------------------------------------
 * IT IS A V2 RUN, AND IT SAYS SO
 * -----------------------------------------------------------------------------
 *
 * A chained run is walked by Factory V2's eleven stations, so the deep view of
 * one is the V2 run page. This page does NOT duplicate it: it shows the line in
 * the context of its chain — which line of how many, what came before it — and
 * links across to the full station transcript. Two pages showing the same
 * stations, drifting apart, is the failure this whole restructure exists to end.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { orgFromSlug, assertSameOrg } from "@/lib/org/slug-scope";
import { bannerForRun, builtRunIds } from "@/lib/factory/built-runs";
import {
  workflowLabelKey, functionLabelKey, FUNCTION_IDS, WORKFLOW_TYPES,
  modelStations, functionNumber,
} from "@/lib/factory/v2-model";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orgSlug: string; chainId: string; runId: string }> };

export default async function ChainLinePage({ params }: Params) {
  const { orgSlug, chainId, runId } = await params;
  const t = await getT();
  const supabase = await createClient();

  const org = await orgFromSlug(supabase, orgSlug);

  const { data: chain } = await supabase
    .from("run_chains")
    .select("id, org_id, prompt, plan_lines, position, status")
    .eq("id", chainId)
    .maybeSingle();
  if (!chain) notFound();
  assertSameOrg(chain.org_id as string, org.id);

  const { data: run } = await supabase
    .from("runs")
    .select("id, org_id, engine, chain_id, workflow_row, status, current_function, spend_usd, created_at, ended_at")
    .eq("id", runId)
    .maybeSingle();
  if (!run) notFound();
  assertSameOrg(run.org_id as string, org.id);

  /*
    THE RUN MUST BELONG TO THIS CHAIN.

    Otherwise `/factory/acme/chains/<chain A>/<a run of chain B>` renders run B's
    stations under chain A's heading — a URL that reads as a fact and is not one.
    `runs.chain_id` is write-once (0062's `runs_chain_id_immutable` trigger), so
    this comparison cannot go stale.
  */
  if (run.chain_id !== chainId) notFound();

  const lines = (chain.plan_lines ?? []) as string[];
  const index = lines.indexOf(run.workflow_row as string);
  const workflow = WORKFLOW_TYPES.find((w) => w.id === run.workflow_row);
  if (!workflow) notFound();

  const stations = modelStations(workflow);
  const decisionAt = new Set(workflow.decisions.map((d) => functionNumber(d.at)));
  const done = Number(run.current_function ?? 0);

  const [{ data: events }, { data: usage }, built] = await Promise.all([
    supabase.from("run_events").select("type, function_id, ts")
      .eq("run_id", runId).order("ts", { ascending: true }),
    supabase.from("usage_ledger").select("function_id, model, units, usd").eq("run_id", runId),
    builtRunIds(supabase, [runId]),
  ]);

  const rows = usage ?? [];
  const spend = Number(run.spend_usd ?? 0);

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <header className="mb-6">
        {/* Back to the CHAIN, not to the chain list — a line is read in the
            context of the request it is part of. */}
        <Link
          href={`/factory/${orgSlug}/chains/${chainId}`}
          className="text-xs underline k-muted"
        >
          {t("chainLine.backToChain")}
        </Link>

        <h1 className="text-xl font-bold mt-2 leading-snug">
          {t(workflowLabelKey(run.workflow_row as string))}
        </h1>

        <div className="flex items-center gap-2 flex-wrap mt-3">
          {/* WHICH line of how many — the fact this page exists to give. An
              index of -1 means the plan no longer names this line, which is a
              real state and prints as such rather than as "line 0". */}
          <span className="k-chip k-chip-quiet k-mono">
            {index >= 0
              ? t("chainLine.position", { n: index + 1, total: lines.length })
              : t("chainLine.notInPlan")}
          </span>
          <span className="k-chip k-chip-quiet k-mono k-tabular">${spend.toFixed(4)}</span>
          {run.status === "done" && (
            <span className="k-chip k-chip-ink">{t("chainLine.finished")}</span>
          )}
        </div>

        <p className="k-muted text-sm mt-3">{chain.prompt as string}</p>
      </header>

      <section className="k-card p-4">
        <div className="k-scroll-x">
          <table className="w-full text-xs">
            <thead>
              <tr className="k-muted text-left">
                <th className="font-normal pb-1.5 w-8"></th>
                <th className="font-normal pb-1.5">{t("chains.col.station")}</th>
                <th className="font-normal pb-1.5">{t("chains.col.model")}</th>
                <th className="font-normal pb-1.5 text-right">{t("chains.col.cost")}</th>
                <th className="font-normal pb-1.5 text-right">{t("chains.col.tokens")}</th>
              </tr>
            </thead>
            <tbody>
              {stations.map((s) => {
                const ran = s <= done;
                const u = rows.find((x) => Number(x.function_id) === s);
                return (
                  <tr key={s} className="border-t" style={{ borderColor: "var(--line, #e8e4dd)" }}>
                    <td className="py-1.5 k-mono k-muted">{ran ? "✓" : ""}</td>
                    <td className="py-1.5">
                      <span className={ran ? "" : "k-muted"}>
                        {t(functionLabelKey(FUNCTION_IDS[s - 1]))}
                      </span>
                      {decisionAt.has(s) && (
                        <span className="k-chip k-chip-stale ml-2">{t("chains.stopsHere")}</span>
                      )}
                    </td>
                    {/* ABSENT IS NOT ZERO — a dash is "nothing recorded", never
                        "it was free". The chain page states the same rule. */}
                    <td className="py-1.5 k-mono k-muted">{u?.model ?? "—"}</td>
                    <td className="py-1.5 k-mono k-tabular text-right">
                      {u ? `$${Number(u.usd).toFixed(4)}` : <span className="k-muted">—</span>}
                    </td>
                    <td className="py-1.5 k-mono k-tabular text-right k-muted">
                      {u ? Number(u.units).toLocaleString("en-GB") : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="k-muted text-xs mt-3">
          {t("chainLine.eventCount", { n: (events ?? []).length })}
        </p>
      </section>

      <div className="mt-4">
        {/* Across to the full transcript rather than repeating it here. Two
            pages rendering the same stations is how they drift. */}
        <Link href={`/factory/${orgSlug}/v2/${runId}`} className="k-btn text-xs px-3 py-1.5">
          {t("chainLine.openTranscript")}
        </Link>
      </div>

      <pre className="k-mono text-[10px] k-muted mt-6 whitespace-pre-wrap leading-relaxed">
        {bannerForRun(built.has(runId))}
      </pre>
    </div>
  );
}
