import Link from "next/link";
import { getLocale, getT, labelOrRaw, type Translate } from "@/lib/i18n/dictionary";
import { workflowLabelKey } from "@/lib/factory/v2-model";
import { REASON_LABEL_KEY } from "@/lib/workflow/attention";
import { ASK_REASON_LABEL_KEY, type DecisionItem } from "@/lib/decisions/inbox";
import { loadDecisionInbox } from "./actions";

export const dynamic = "force-dynamic";

/**
 * The decision inbox — issue #97's surface half. `/waiting` answers "what has
 * stopped for a PERSON in this org"; this page answers the narrower question
 * a person opens their laptop with: "which of those are MINE to clear?"
 *
 * Everything here is DERIVED through `src/lib/decisions/inbox.ts` from the one
 * attention definition; the page adds no filter and stores nothing. The split
 * is by clearance because clearance is the only "yours" the schema holds today
 * — when #97's addressee column lands, the module narrows and this page shows
 * a name chip, with no second definition to reconcile.
 *
 * The route check does not protect this page; RLS does. A signed-out caller's
 * client holds no session, every query answers for nobody, and the inbox
 * renders its refusal sentence rather than another org's asks.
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

function Item({ item, t, locale }: { item: DecisionItem; t: Translate; locale: string }) {
  const w = item.workflow;
  return (
    <li className="px-4 py-3 flex items-center gap-3 flex-wrap">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate">
          {labelOrRaw(t, workflowLabelKey(w.workflowRow), w.workflowRow)}
          {w.outputName && (
            <span className="k-mono text-xs ml-2" style={{ color: "var(--muted)" }}>
              {w.outputName}
            </span>
          )}
        </div>
        {/* The headline may genuinely be Thai — a run over a Thai corpus asks
            in the corpus's words — so it carries its own lang. */}
        {item.ask && (
          <p className="text-sm mt-0.5 truncate" lang="th">
            {item.ask.headline}
          </p>
        )}
        <div className="text-xs mt-0.5 flex items-center gap-2 flex-wrap" style={{ color: "var(--muted)" }}>
          {w.waitingReason && (
            <span className="k-chip k-chip-stale">{t(REASON_LABEL_KEY[w.waitingReason])}</span>
          )}
          {/* Raw value when the key misses: an unlisted reason is a schema change. */}
          {item.ask && (
            <span className="k-chip k-chip-quiet">
              {labelOrRaw(t, ASK_REASON_LABEL_KEY[item.ask.reason] ?? `asks.reason.${item.ask.reason}`, item.ask.reason)}
            </span>
          )}
          {!item.mine && item.requiredRole && (
            <span className="k-chip k-chip-crit">
              {t("decisions.needsRole", {
                role: labelOrRaw(t, `roles.${item.requiredRole}`, item.requiredRole),
              })}
            </span>
          )}
          {item.ask?.deadline && (
            <span>{t("decisions.by", { when: new Date(item.ask.deadline).toLocaleString("en-GB") })}</span>
          )}
          <time dateTime={w.updatedAt}>{relative(w.updatedAt, locale)}</time>
        </div>
      </div>
      <Link href={w.href} className="k-btn-ghost text-xs px-3 py-1.5">
        {t("decisions.open")}
      </Link>
    </li>
  );
}

export default async function DecisionsPage() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const inbox = await loadDecisionInbox();

  return (
    <main className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">{t("decisions.title")}</h1>
        <p className="text-sm mt-1 max-w-2xl" style={{ color: "var(--muted)" }}>
          {t("decisions.lede")}
        </p>
      </header>

      {!inbox.ok ? (
        <p className="k-card p-6 text-sm" style={{ color: "var(--muted)" }}>
          {inbox.message}
        </p>
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="text-sm font-semibold mb-2">
              {t("decisions.yours")}
              {inbox.yours.length > 0 && (
                <span className="k-mono text-xs ml-2 k-tabular" style={{ color: "var(--muted)" }}>
                  {t("decisions.count", { count: inbox.yours.length })}
                </span>
              )}
            </h2>
            {inbox.yours.length === 0 ? (
              <p className="k-card p-6 text-sm" style={{ color: "var(--muted)" }}>
                {t("decisions.yoursEmpty")}
              </p>
            ) : (
              <ul className="k-card divide-y" style={{ borderColor: "var(--line)" }}>
                {inbox.yours.map((item) => (
                  <Item key={item.workflow.runId} item={item} t={t} locale={locale} />
                ))}
              </ul>
            )}
          </section>

          {inbox.others.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold mb-2">
                {t("decisions.others")}
                <span className="k-mono text-xs ml-2 k-tabular" style={{ color: "var(--muted)" }}>
                  {t("decisions.count", { count: inbox.others.length })}
                </span>
              </h2>
              <p className="text-xs mb-2" style={{ color: "var(--muted)" }}>
                {t("decisions.othersLede")}
              </p>
              <ul className="k-card divide-y" style={{ borderColor: "var(--line)" }}>
                {inbox.others.map((item) => (
                  <Item key={item.workflow.runId} item={item} t={t} locale={locale} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
