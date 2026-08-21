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

export const dynamic = "force-dynamic";

export default async function LegacyV2RunUrl(
  { params }: { params: Promise<{ runId: string }> },
) {
  const { runId } = await params;
  const supabase = await createClient();

  const { data: run } = await supabase
    .from("runs")
    .select("id, org_id, chain_id, orgs(slug)")
    .eq("id", runId)
    .maybeSingle();
  if (!run) notFound();

  const slug = (run.orgs as { slug: string } | null)?.slug;
  if (!slug) notFound();

  /* A chained run belongs to its chain's line page — an address that did not
     exist when these URLs were being handed out. */
  if (run.chain_id) redirect(`/factory/${slug}/chains/${run.chain_id}/${runId}`);
  redirect(`/factory/${slug}/v2/${runId}`);
}
