/**
 * The old flat run URL, kept alive.
 *
 * `/factory/[orgSlug]/[runId]` was where a Factory run lived until the tree grew
 * `runs/`, `v2/` and `chains/` segments. Every such URL that anybody bookmarked,
 * pasted into a ticket or linked from an email still resolves — permanently, not
 * for a deprecation window. A dead link to a run is the same failure this whole
 * restructure was asked to fix, arriving from the other direction.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS FILE HAS TO EXIST AT ALL
 * -----------------------------------------------------------------------------
 *
 * Next gives a static segment priority over a dynamic sibling, so
 * `/factory/acme/runs/<id>` reaches `runs/[runId]` even with this file present.
 * What this catches is the leftover shape — `/factory/acme/<id>` — which would
 * otherwise 404.
 *
 * It also catches `/factory/acme/v2` and `/factory/acme/chains` with nothing
 * after them: those match `[runId]` with the literal text "v2" or "chains",
 * which is exactly the collision that made explicit segments the right choice.
 * `isUuid` refuses them rather than redirecting to `runs/v2`.
 *
 * -----------------------------------------------------------------------------
 * IT REDIRECTS BY ENGINE, BECAUSE THE OLD URL DID NOT KNOW ABOUT V2
 * -----------------------------------------------------------------------------
 *
 * 0069's column is what makes that possible. A Factory run goes to `runs/`, a V2
 * run to `v2/`, and a CHAINED run to its line inside its chain — which is a page
 * that did not exist when these URLs were being handed out.
 */
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { orgFromSlug, assertSameOrg } from "@/lib/org/slug-scope";

export const dynamic = "force-dynamic";

/** Refuses "v2" and "chains" without touching the database. */
const isUuid = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export default async function LegacyRunUrl(
  { params }: { params: Promise<{ orgSlug: string; runId: string }> },
) {
  const { orgSlug, runId } = await params;
  if (!isUuid(runId)) notFound();

  const supabase = await createClient();
  const org = await orgFromSlug(supabase, orgSlug);

  const { data: run } = await supabase
    .from("runs")
    .select("id, org_id, engine, chain_id")
    .eq("id", runId)
    .maybeSingle();
  if (!run) notFound();
  assertSameOrg(run.org_id as string, org.id);

  if (run.chain_id) {
    redirect(`/factory/${orgSlug}/chains/${run.chain_id}/${runId}`);
  }
  redirect(
    run.engine === "v2"
      ? `/factory/${orgSlug}/v2/${runId}`
      : `/factory/${orgSlug}/runs/${runId}`,
  );
}
