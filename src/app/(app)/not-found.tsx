import Link from "next/link";
import { getT } from "@/lib/i18n/dictionary";

/**
 * The 404 INSIDE the signed-in shell.
 *
 * Every `notFound()` under `(app)` lands here rather than on the root boundary,
 * so the sidebar survives and the reader is still somewhere rather than
 * nowhere. That matters more here than on the root page: the calls that reach
 * this one are mostly not bad addresses at all — a run scoped away by RLS, a
 * chain under the wrong org slug, a workflow whose id does not belong to the
 * project in the URL. The person following those links was already working.
 *
 * Same strings as the root page, deliberately. They describe the same three
 * indistinguishable cases, and a second wording would invite someone to make it
 * more specific on one of the two surfaces — which is the disclosure
 * `slug-scope.ts` chose `notFound()` to avoid.
 */
export default async function AppNotFound() {
  const t = await getT();

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-10 max-w-xl mx-auto w-full">
      <h1 className="text-xl font-bold">{t("notFound.title")}</h1>
      <p className="k-muted text-sm leading-relaxed mt-3 max-w-2xl">{t("notFound.body")}</p>
      <p className="mt-5">
        <Link href="/projects" className="k-btn px-4 py-2 text-sm inline-block">
          {t("notFound.backToProjects")}
        </Link>
      </p>
    </div>
  );
}
