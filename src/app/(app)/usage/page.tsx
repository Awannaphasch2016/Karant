import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * Spend, from `usage_ledger` and nowhere else.
 *
 * ---------------------------------------------------------------------------
 * WHY THE PAGE SAYS WHAT IT DOES NOT COUNT
 * ---------------------------------------------------------------------------
 *
 * S6 asks for real numbers from `usage_ledger`. The numbers are real; they are
 * not yet complete, and a spend page that quietly under-reports is worse than
 * no spend page — someone budgets from it.
 *
 * OCR, captioning and embedding all meter through `recordUsage`. **Answer
 * generation does not.** Every question asked on `/ask` costs money that never
 * reaches this table, and the reason is a deliberate constraint rather than an
 * oversight: `usageKey()` refuses an idempotency key built from a timestamp or
 * a random value, because a key like that bills twice on a retry. A metered
 * step therefore needs a persisted row to key on — a job, a run, a document —
 * and a question typed into a box has none yet.
 *
 * So the omission is named on screen, next to the total, rather than left for
 * someone to discover by comparing this page against an invoice.
 *
 * ---------------------------------------------------------------------------
 * NO CLEARANCE CHECK
 * ---------------------------------------------------------------------------
 *
 * `usage_ledger`'s policies decide what this query returns. A junior reading
 * this page sees whatever RLS gives them, which may be nothing — and the page
 * renders that honestly rather than redirecting. Build every page as though the
 * route check did not exist.
 */

/** Rows read for aggregation. Beyond this the page says so rather than lying. */
const MAX_ROWS = 5000;

/* `kind` is a ledger column value; the words for it are interface. */
const KIND_KEYS = new Set(["ocr_page", "vision_image", "embedding", "generation", "rerank"]);

const usd = (n: number) => `$${n.toFixed(4)}`;

export default async function UsagePage() {
  const supabase = await createClient();
  const t = await getT();

  const [{ data: rows, count }, { data: projects }] = await Promise.all([
    supabase
      .from("usage_ledger")
      .select("project_id, kind, vendor, model, units, usd, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .limit(MAX_ROWS),
    supabase.from("projects").select("id, name"),
  ]);

  const ledger = (rows ?? []) as {
    project_id: string | null; kind: string; vendor: string | null;
    model: string | null; units: number | null; usd: number | null; created_at: string;
  }[];

  const projectName = new Map((projects ?? []).map((p) => [p.id as string, p.name as string]));

  const total = ledger.reduce((n, r) => n + Number(r.usd ?? 0), 0);

  const byKind = new Map<string, { usd: number; n: number }>();
  const byProject = new Map<string, { usd: number; n: number }>();
  const byModel = new Map<string, { usd: number; n: number }>();
  for (const r of ledger) {
    const amount = Number(r.usd ?? 0);
    const k = byKind.get(r.kind) ?? { usd: 0, n: 0 };
    k.usd += amount; k.n++; byKind.set(r.kind, k);

    const pKey = r.project_id ?? "—";
    const p = byProject.get(pKey) ?? { usd: 0, n: 0 };
    p.usd += amount; p.n++; byProject.set(pKey, p);

    const mKey = `${r.vendor ?? "?"} · ${r.model ?? "?"}`;
    const m = byModel.get(mKey) ?? { usd: 0, n: 0 };
    m.usd += amount; m.n++; byModel.set(mKey, m);
  }

  const truncated = (count ?? 0) > ledger.length;

  return (
    <main className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <h1 className="text-xl sm:text-2xl font-bold">{t("usage.title")}</h1>
      <p className="text-sm k-muted mt-1 max-w-2xl">
        {t("usage.ledeLead")} <span className="k-mono">usage_ledger</span>
      </p>

      {ledger.length === 0 ? (
        <p className="k-card p-4 text-sm k-muted mt-6">{t("usage.empty")}</p>
      ) : (
        <>
          <section className="k-card p-4 mt-6">
            <p className="text-sm k-muted">{t("usage.totalLabel")}</p>
            <p className="text-3xl font-bold k-tabular">{usd(total)}</p>
            <p className="text-sm k-muted mt-1">
              {t("usage.entries", {
                count: (count ?? ledger.length).toLocaleString("en-GB"),
              })}
            </p>

            {/*
              THE OMISSION, BESIDE THE TOTAL RATHER THAN BELOW THE FOLD.
              A number labelled "total" that is not the total is the one thing a
              spend page must not show.
            */}
            <p
              className="text-sm mt-3 pt-3"
              style={{ borderTop: "1px solid var(--line)", color: "var(--crit)" }}
            >
              {t("usage.notEverything")}
            </p>
            <p className="text-sm k-muted mt-1">{t("usage.notMeteredNote")}</p>
          </section>

          {truncated && (
            <p className="text-sm mt-4" style={{ color: "var(--crit)" }}>
              {t("usage.truncated", {
                shown: ledger.length.toLocaleString("en-GB"),
                total: (count ?? 0).toLocaleString("en-GB"),
              })}
            </p>
          )}

          <h2 className="font-semibold mt-8 mb-2">{t("usage.byStep")}</h2>
          <div className="k-scroll-x">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left k-muted">
                  <th className="py-1">{t("usage.colStep")}</th>
                  <th className="py-1 text-right">{t("usage.colCalls")}</th>
                  <th className="py-1 text-right">{t("usage.colSpend")}</th>
                </tr>
              </thead>
              <tbody>
                {[...byKind.entries()].sort((a, b) => b[1].usd - a[1].usd).map(([kind, v]) => (
                  <tr key={kind} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="py-1.5">{KIND_KEYS.has(kind) ? t(`usage.kind.${kind}`) : kind}</td>
                    <td className="py-1.5 text-right k-tabular">{v.n.toLocaleString("en-GB")}</td>
                    <td className="py-1.5 text-right k-tabular">{usd(v.usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="font-semibold mt-8 mb-2">{t("usage.byProject")}</h2>
          <div className="k-scroll-x">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left k-muted">
                  <th className="py-1">{t("usage.colProject")}</th>
                  <th className="py-1 text-right">{t("usage.colCalls")}</th>
                  <th className="py-1 text-right">{t("usage.colSpend")}</th>
                </tr>
              </thead>
              <tbody>
                {[...byProject.entries()].sort((a, b) => b[1].usd - a[1].usd).map(([pid, v]) => (
                  <tr key={pid} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="py-1.5" lang="th">
                      {projectName.get(pid) ?? (
                        <span className="k-muted">{t("usage.unattributed")}</span>
                      )}
                    </td>
                    <td className="py-1.5 text-right k-tabular">{v.n.toLocaleString("en-GB")}</td>
                    <td className="py-1.5 text-right k-tabular">{usd(v.usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="font-semibold mt-8 mb-2">{t("usage.byModel")}</h2>
          <div className="k-scroll-x">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left k-muted">
                  <th className="py-1">{t("usage.colModel")}</th>
                  <th className="py-1 text-right">{t("usage.colCalls")}</th>
                  <th className="py-1 text-right">{t("usage.colSpend")}</th>
                </tr>
              </thead>
              <tbody>
                {[...byModel.entries()].sort((a, b) => b[1].usd - a[1].usd).map(([m, v]) => (
                  <tr key={m} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="py-1.5 k-mono text-xs">{m}</td>
                    <td className="py-1.5 text-right k-tabular">{v.n.toLocaleString("en-GB")}</td>
                    <td className="py-1.5 text-right k-tabular">{usd(v.usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
