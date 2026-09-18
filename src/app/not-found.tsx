import Link from "next/link";
import { getT } from "@/lib/i18n/dictionary";

/**
 * The 404, in the reader's language — `/not-found`, the root boundary.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS FILE EXISTS AT ALL
 * -----------------------------------------------------------------------------
 *
 * There was no `not-found.tsx` anywhere in this repository until 2026-09-12, so
 * every `notFound()` — twenty-four call sites — rendered Next's built-in page:
 * English only, outside the shell, no way back. On a product whose first
 * non-negotiable is that no user-facing string lives in a component in either
 * language, the single most-hit screen in the app was untranslated.
 *
 * And it is not only a missing-page screen. `slug-scope.ts` answers "this run
 * belongs to another organisation" with `notFound()`, deliberately, so that the
 * refusal discloses nothing. That makes this page an AUTHORIZATION answer as
 * often as an addressing one, which is why the wording below refuses to
 * speculate about which of the three it is — naming the case would give back
 * exactly what the 404 was chosen to withhold.
 *
 * -----------------------------------------------------------------------------
 * TWO OF THESE, AND THEY ARE NOT THE SAME PAGE
 * -----------------------------------------------------------------------------
 *
 * This one renders under the ROOT layout, so it carries no sidebar and assumes
 * no session — it is what an unmatched URL and any `notFound()` outside `(app)`
 * reaches. `(app)/not-found.tsx` renders inside the signed-in shell, where the
 * nav itself is the way back. Both offer a link out, because a dead end with no
 * exit is the half of Next's default that hurts most.
 */
export default async function NotFound() {
  const t = await getT();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-4 px-6 py-12">
      <h1 className="text-2xl font-bold">{t("notFound.title")}</h1>
      <p className="k-muted text-sm leading-relaxed">{t("notFound.body")}</p>
      <div className="flex flex-wrap gap-3">
        {/*
          BOTH DOORS, because this page cannot tell which one applies. It renders
          for a signed-in person on a stale link and for a stranger alike, and
          reading the session here to choose would make an error page depend on
          a query that can itself fail.
        */}
        <Link href="/projects" className="k-btn px-4 py-2 text-sm">
          {t("notFound.backToProjects")}
        </Link>
        <Link href="/login" className="k-btn-ghost px-4 py-2 text-sm">
          {t("notFound.backToSignIn")}
        </Link>
      </div>
    </main>
  );
}
