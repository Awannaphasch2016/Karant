/**
 * The old org-less V2 run URL, kept alive.
 *
 * `/factory-v2/[runId]` is where every V2 run has lived, and the org was nowhere
 * in it — which is the complaint that prompted the move. The page is now
 * `/factory/[orgSlug]/v2/[runId]`; this resolves the run's org and sends the
 * reader there.
 *
 * The lookup is the whole reason this is a page and not a `redirects()` entry in
 * `next.config.ts`: a static rewrite cannot know which org slug to put in the
 * URL, because that fact is a row in the database.
 *
 * RLS still scopes it. A run the reader may not see returns nothing and this
 * 404s, which is the same answer a run id that does not exist gives — the
 * redirect discloses no more than the old page did.
 */
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { runHref } from "@/lib/runs/href";

export const dynamic = "force-dynamic";

export default async function LegacyV2RunUrl(
  { params }: { params: Promise<{ runId: string }> },
) {
  const { runId } = await params;
  const supabase = await createClient();

  const { data: run } = await supabase
    .from("runs")
    /* `engine` is not decoration here — see below. */
    .select("id, org_id, engine, chain_id, orgs(slug)")
    .eq("id", runId)
    .maybeSingle();
  if (!run) notFound();

  /*
    ONE RULE FOR WHERE A RUN LIVES, and it is not re-derived here.

    This redirected every non-chained run to `/factory/<slug>/v2/<runId>`
    whatever its engine, and that page `notFound()`s anything but `engine =
    'v2'` (0069) — so an old flat URL for a Factory run answered 404 rather than
    the page it had always resolved to. `runs.engine` DEFAULTS to `'factory'`,
    so this was not only about rows from before the cut.

    `runHref` knows the three answers, including `/agents/<id>` for a run with
    no station view and for a row whose org slug could not be read. The missing
    slug is no longer a 404: bouncing to the flat page shows the run, which is
    what this URL was always for.
  */
  redirect(
    runHref({
      id: run.id as string,
      chain_id: run.chain_id as string | null,
      engine: run.engine as string | null,
      orgs: run.orgs as { slug: string } | null,
    }),
  );
}
