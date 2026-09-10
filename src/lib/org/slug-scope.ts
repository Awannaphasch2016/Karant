/**
 * The org in the URL has to be the org the thing belongs to.
 *
 * Every run and chain now lives under `/factory/[orgSlug]/…`, which makes the
 * slug part of the address rather than decoration. That creates a failure the
 * old flat URLs could not have:
 *
 *   RLS scopes a run to what the reader may SEE, and a person can belong to more
 *   than one organisation — CLAUDE.md's own example, "a person can be owner of
 *   one org and junior of another". So a run belonging to `acme` opens perfectly
 *   well at `/factory/globex/v2/<runId>` unless something compares them. The
 *   page renders, the header says Globex, and the run is Acme's.
 *
 * Nothing is disclosed by that — the reader could already see the run — but the
 * PAGE IS LYING ABOUT WHOSE WORK IT IS, and it is the kind of screenshot that
 * ends up in the wrong client's inbox. Costs and clearances are shown per org on
 * these pages, which is the same reason `/factory/[orgSlug]` reads membership
 * off the row for the slug rather than off the cookie.
 *
 * -----------------------------------------------------------------------------
 * 404, NOT A REDIRECT TO THE RIGHT ORG
 * -----------------------------------------------------------------------------
 *
 * A redirect would confirm that the id exists somewhere the reader cannot see,
 * for the case where they are not a member of the owning org. `notFound()` is
 * the answer this codebase already gives for "no such row" and "not yours"
 * alike — `/chains/[chainId]` says so, and `/factory/[orgSlug]` says membership
 * "is not disclosed by the difference".
 */
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Resolve a slug to an org the caller is a member of, or 404.
 *
 * `orgs` is readable only by members, so an org the reader does not belong to
 * returns nothing — the same answer a slug matching nothing gives.
 */
export async function orgFromSlug(
  supabase: SupabaseClient<Database>,
  orgSlug: string,
): Promise<{ id: string; slug: string; name: string }> {
  const { data: org } = await supabase
    .from("orgs")
    .select("id, slug, name")
    .eq("slug", orgSlug)
    .maybeSingle();
  if (!org) notFound();
  return { id: org.id as string, slug: org.slug as string, name: org.name as string };
}

/**
 * 404 unless the row's org is the org in the URL.
 *
 * Takes the ids rather than doing the lookup, because the caller has already
 * fetched the row it is about to render — a second query to re-ask a question
 * the row in hand answers is waste, and would drift from it.
 */
export function assertSameOrg(rowOrgId: string | null | undefined, orgId: string): void {
  if (!rowOrgId || rowOrgId !== orgId) notFound();
}
