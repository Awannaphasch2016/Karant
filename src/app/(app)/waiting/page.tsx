import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getLocale, getT, labelOrRaw } from "@/lib/i18n/dictionary";
import { workflowLabelKey } from "@/lib/factory/v2-model";
import { loadOrgWaiting, REASON_LABEL_KEY, type WorkflowSummary } from "@/lib/workflow/attention";

export const dynamic = "force-dynamic";

/**
 * Every workflow in the current company that has stopped for a person, grouped
 * by project. docs/ui-redesign/plan.html, "The sidebar": one place for every
 * kind of waiting — an open ask, a gate nobody has opened, a decision a
 * station is paused on.
 *
 * The page adds no filter of its own: `loadOrgWaiting` reads through RLS as
 * the signed-in user, so a junior's list is a junior's projects.
 */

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

export default async function WaitingPage() {
  const supabase = await createClient();
  const { current } = await getCurrentOrg();
  if (!current) redirect("/onboarding");
  const [t, locale] = await Promise.all([getT(), getLocale()]);

  const rows = await loadOrgWaiting(supabase, current.org_id);

  const projectIds = Array.from(new Set(rows.map((r) => r.projectId)));
  const names = new Map<string, string>();
  if (projectIds.length > 0) {
    const { data } = await supabase.from("projects").select("id, name").in("id", projectIds);
    for (const p of data ?? []) names.set(p.id, p.name);
  }

  const byProject = new Map<string, WorkflowSummary[]>();
  for (const r of rows) {
    const list = byProject.get(r.projectId) ?? [];
    list.push(r);
    byProject.set(r.projectId, list);
  }

  return (
    <main className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">{t("waiting.title")}</h1>
        <p className="text-sm mt-1 max-w-2xl" style={{ color: "var(--muted)" }}>
          {t("waiting.lede")}
        </p>
        {rows.length > 0 && (
          <p className="k-mono text-xs mt-2 k-tabular" style={{ color: "var(--muted)" }}>
            {t("waiting.count", { count: rows.length })}
          </p>
        )}
      </header>

      {rows.length === 0 ? (
        <p className="k-card p-6 text-sm" style={{ color: "var(--muted)" }}>
          {t("waiting.nothing")}
        </p>
      ) : (
        <div className="space-y-8">
          {Array.from(byProject.entries()).map(([projectId, list]) => (
            <section key={projectId}>
              <h2 className="text-sm font-semibold mb-2">
                <Link href={`/projects/${projectId}`} className="hover:underline">
                  {names.get(projectId) ?? projectId}
                </Link>
              </h2>
              <ul className="k-card divide-y" style={{ borderColor: "var(--line)" }}>
                {list.map((w) => (
                  <li key={w.runId} className="px-4 py-3 flex items-center gap-3 flex-wrap">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {labelOrRaw(t, workflowLabelKey(w.workflowRow), w.workflowRow)}
                        {w.outputName && (
                          <span className="k-mono text-xs ml-2" style={{ color: "var(--muted)" }}>
                            {w.outputName}
                          </span>
                        )}
                      </div>
                      <div className="text-xs mt-0.5 flex items-center gap-2" style={{ color: "var(--muted)" }}>
                        {w.waitingReason && (
                          <span className="k-chip k-chip-stale">{t(REASON_LABEL_KEY[w.waitingReason])}</span>
                        )}
                        <time dateTime={w.updatedAt}>{relative(w.updatedAt, locale)}</time>
                      </div>
                    </div>
                    <Link href={w.href} className="k-btn-ghost text-xs px-3 py-1.5">
                      {t("waiting.open")}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
