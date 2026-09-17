import Link from "next/link";
import { getT } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * /chains/guide — how to run a chain, end to end, as a checklist.
 *
 * WHY IT IS SIGNED-IN AND NOT PUBLIC, unlike /tutorial. That page exists for
 * somebody who has no account yet and is holding nothing but a URL. This one
 * describes a surface only a member can reach, names the buttons on it, and is
 * read WHILE doing the thing — so it sits behind the same door as the flow it
 * describes. It is deliberately NOT in middleware's PUBLIC_PATHS.
 *
 * WHY THE CHECKBOXES ARE PLAIN HTML AND CARRY NO STATE. A person ticks them to
 * keep their place across thirteen steps in one sitting. Persisting that would
 * mean a table, a write path and a per-user row — for a scratch mark that means
 * nothing tomorrow. The browser holds them for as long as the page is open,
 * which is exactly as long as they are true. No client component, no JS.
 *
 * Every string lives in src/messages/{en,th}.json under `chainGuide.*`.
 */
export default async function ChainGuidePage() {
  const t = await getT();

  /* Thirteen steps, in the order the form actually presents them. Kept as a
     list rather than thirteen copies of the same markup so a step cannot be
     styled differently from its neighbours by accident. */
  const steps = Array.from({ length: 13 }, (_, i) => [
    `chainGuide.s${i + 1}Title`,
    `chainGuide.s${i + 1}Body`,
  ] as const);

  return (
    <main className="mx-auto max-w-3xl p-6">
      <header className="mb-6">
        <h1 className="text-lg font-semibold">{t("chainGuide.title")}</h1>
        <p className="k-muted text-sm mt-1 max-w-2xl">{t("chainGuide.lede")}</p>
      </header>

      <section className="k-card p-4 mb-6">
        <h2 className="text-xs font-semibold uppercase tracking-wide k-muted">
          {t("chainGuide.exampleLabel")}
        </h2>
        <p className="text-sm mt-1 max-w-2xl">{t("chainGuide.exampleBody")}</p>
      </section>

      <ol className="flex flex-col gap-3">
        {steps.map(([titleKey, bodyKey]) => (
          <li key={titleKey} className="k-card p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0"
                aria-label={t(titleKey)}
              />
              <span>
                <span className="block text-sm font-semibold">{t(titleKey)}</span>
                <span className="block k-muted text-sm mt-1">{t(bodyKey)}</span>
              </span>
            </label>
          </li>
        ))}
      </ol>

      <section className="k-card p-4 mt-6">
        <h2 className="text-sm font-semibold">{t("chainGuide.costTitle")}</h2>
        <p className="k-muted text-sm mt-1 max-w-2xl">{t("chainGuide.costBody")}</p>
      </section>

      <section className="k-card p-4 mt-3">
        <h2 className="text-sm font-semibold">{t("chainGuide.stopTitle")}</h2>
        <p className="k-muted text-sm mt-1 max-w-2xl">{t("chainGuide.stopBody")}</p>
      </section>

      <p className="mt-6">
        <Link href="/projects" className="k-btn px-4 py-2 text-sm inline-block">
          {t("nav.projects")}
        </Link>
      </p>
    </main>
  );
}
