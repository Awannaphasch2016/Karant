/**
 * Station 0 — the page that comes before Trigger.
 *
 * prompt/CHAINS.md §4. The server half is small on purpose: it loads the
 * projects a person may start a chain in, and everything else happens against
 * routes that enforce their own rules.
 *
 * -----------------------------------------------------------------------------
 * THE PROJECT LIST IS SCOPED BY RLS, NOT BY THIS QUERY
 * -----------------------------------------------------------------------------
 *
 * CLAUDE.md: *"Build every page as though the route check did not exist."* This
 * selects from `projects` with no org filter and no clearance test, because
 * `visible_project_ids()` already narrows it in the policy — and a filter here
 * would be a second copy of that rule, drifting quietly the day the policy
 * changes.
 *
 * The clearance bar for STARTING a chain is 20, and it is enforced by 0065's
 * INSERT policy rather than by hiding this page. Somebody below the bar can
 * reach it, fill it in and be refused with a sentence — which is the correct
 * failure, because the alternative is a nav item that silently is not there.
 */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { NewChainForm } from "./NewChainForm";

export const dynamic = "force-dynamic";

/*
  `?project=` PRESELECTS, exactly as `/upload?project=` does.

  The project workspace is where most chains start, and arriving here having
  already chosen a project only to be handed someone else's is the failure this
  parameter exists against. It is a PRESENTATION hint and nothing more: the form
  resolves it against the list RLS returned, so an id for a project this person
  cannot see selects nothing and falls back — and `createChain` re-checks the
  project on the server whatever the form sends.
*/
export default async function NewChainPage(
  { searchParams }: { searchParams: Promise<{ project?: string }> },
) {
  const { project: preselected } = await searchParams;
  const t = await getT();
  const supabase = await createClient();

  const { data: whoami } = await supabase.rpc("karant_whoami");
  const me = whoami?.[0];

  const { data: projects } = await supabase
    .from("projects")
    .select("id, name")
    .order("name");

  const list = (projects ?? []).map((p) => ({ id: p.id as string, name: p.name as string }));

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <header className="mb-6">
        <Link href="/chains" className="text-xs underline k-muted">{t("chains.backToList")}</Link>
        <div
          className="k-mono text-[11px] tracking-wider uppercase mt-2"
          style={{ color: "var(--verify)" }}
        >
          {(me?.org_name as string) ?? t("chains.eyebrow")}
        </div>
        <h1 className="text-2xl font-bold mt-1">{t("chainsNew.title")}</h1>
        <p className="k-muted text-sm mt-1 max-w-2xl">{t("chainsNew.lede")}</p>
        {/* Beside the form, not buried in a menu: this is the page a person
            is ON when a disabled button stops them. */}
        <p className="mt-2">
          <Link href="/chains/guide" className="k-muted text-xs underline">
            {t("chains.guideLink")}
          </Link>
        </p>
      </header>

      {/*
        A PROJECT IS REQUIRED, AND SAYING SO BEATS AN EMPTY DROPDOWN.

        The coverage gate runs against a project. With none visible there is
        nothing to gate and nothing to chain, and a disabled form with an empty
        select reads as broken rather than as "you have no projects".
      */}
      {list.length === 0 ? (
        <div className="k-card p-6 text-center k-muted text-sm">{t("chainsNew.noProjects")}</div>
      ) : (
        <NewChainForm projects={list} initialProjectId={preselected} />
      )}
    </div>
  );
}
