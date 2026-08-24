/**
 * The old org-less chain URL, kept alive.
 *
 * `/chains/[chainId]` was the chain detail page. It is now
 * `/factory/[orgSlug]/chains/[chainId]`, so that the address says whose chain it
 * is — a person can belong to several organisations, and a URL that omits the
 * org renders one org's work under whatever the header happens to say.
 *
 * `/chains` itself stays exactly where it is: it is a nav item and a
 * cross-project list of every chain the reader can see, which is a different
 * thing from one chain belonging to one org. Its rows now link into the factory
 * tree.
 *
 * The org slug has to be looked up, which is why this is a page rather than a
 * `redirects()` rule — a static rewrite has no way to learn it.
 */
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LegacyChainUrl(
  { params }: { params: Promise<{ chainId: string }> },
) {
  const { chainId } = await params;
  const supabase = await createClient();

  /* RLS scopes this. A chain the reader cannot see returns nothing and 404s,
     which is the answer the page it replaces already gave. */
  const { data: chain } = await supabase
    .from("run_chains")
    .select("id, orgs(slug)")
    .eq("id", chainId)
    .maybeSingle();
  if (!chain) notFound();

  const slug = (chain.orgs as { slug: string } | null)?.slug;
  if (!slug) notFound();

  redirect(`/factory/${slug}/chains/${chainId}`);
}
