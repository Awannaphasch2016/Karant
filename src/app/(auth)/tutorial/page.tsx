import Link from "next/link";
import { getT } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * /tutorial — issue #116: the zero-credential onboarding path, as a page.
 *
 * PUBLIC on purpose (middleware PUBLIC_PATHS): the reader is a brand-new user
 * holding nothing but a URL someone sent them — they have no session, and the
 * page must not require one. It links into /signup and /login and claims
 * nothing about any specific organisation: per 0042/0045, which orgs exist is
 * exactly what an unauthenticated surface must not reveal.
 *
 * Every string lives in src/messages/{en,th}.json under `tutorial.*`.
 */
export default async function TutorialPage() {
  const t = await getT();

  const steps = [
    ["tutorial.step1Title", "tutorial.step1Body"],
    ["tutorial.step2Title", "tutorial.step2Body"],
    ["tutorial.step3Title", "tutorial.step3Body"],
    ["tutorial.step4Title", "tutorial.step4Body"],
    ["tutorial.step5Title", "tutorial.step5Body"],
    ["tutorial.step6Title", "tutorial.step6Body"],
    ["tutorial.step7Title", "tutorial.step7Body"],
  ] as const;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600">
          {t("app.name")}
        </p>
        <h1 className="text-2xl font-semibold">{t("tutorial.title")}</h1>
        <p className="text-sm text-neutral-500">{t("tutorial.intro")}</p>
      </header>

      <ol className="flex flex-col gap-5">
        {steps.map(([titleKey, bodyKey]) => (
          <li
            key={titleKey}
            className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800"
          >
            <h2 className="text-sm font-semibold">{t(titleKey)}</h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {t(bodyKey)}
            </p>
          </li>
        ))}
      </ol>

      <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
        {t("tutorial.noCredential")}
      </p>

      <div className="flex flex-col items-start gap-2">
        <Link
          href="/signup"
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          {t("tutorial.cta")}
        </Link>
        <Link href="/login" className="text-sm text-emerald-700 underline dark:text-emerald-400">
          {t("tutorial.haveAccount")}
        </Link>
      </div>
    </main>
  );
}
