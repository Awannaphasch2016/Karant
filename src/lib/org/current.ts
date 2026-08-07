import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ORG_COOKIE, pickOrg, type Membership } from "./config";

export type CurrentOrg = {
  /** Undefined when the caller belongs to no org — or when `error` is set. */
  current: Membership | undefined;
  /** Every membership, already ordered by 0046's `ORDER BY o.name, o.id`. */
  memberships: Membership[];
  /**
   * Why the RPC failed, when it did.
   *
   * Carried rather than swallowed because "we could not read your permissions"
   * and "you belong to no organisation" are different sentences, and callers
   * already distinguished them — `projects/actions.ts` has separate messages
   * for each. Collapsing both into an empty membership list would report a
   * transport failure as a fact about the reader's account, which is the same
   * shape of error as reporting absence of a clause as absence of an obligation.
   */
  error: string | null;
};

/**
 * Which org this request is about, and every org it could have been about.
 *
 * ---------------------------------------------------------------------------
 * ONE RPC, AND CALLERS TAKE BOTH HALVES
 * ---------------------------------------------------------------------------
 *
 * Returning `memberships` alongside `current` is not convenience. A page that
 * only receives `current` has no way to render a switcher, and would have to
 * call `karant_whoami()` a second time to build one — so the two would be read
 * from two round trips and could disagree if a membership changed between them.
 *
 * Every call site that previously wrote `whoami?.[0]` now calls this instead.
 * The RPC count is unchanged: one per render, exactly as before.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS FUNCTION DOES NOT DO
 * ---------------------------------------------------------------------------
 *
 * It does not authorise anything, and it must never be used as though it did.
 * `karant_whoami()` reports permissions and grants none — 0003 says so in its
 * own header. A page built on the assumption that `current.can_see_costs`
 * keeps a document off the screen is a page relying on the wrong layer: RLS
 * decides, and the answer must be identical if this function is deleted.
 */
export async function getCurrentOrg(): Promise<CurrentOrg> {
  const supabase = await createClient();
  const [{ data, error }, store] = await Promise.all([
    supabase.rpc("karant_whoami"),
    cookies(),
  ]);

  const memberships = (data ?? []) as Membership[];
  return {
    memberships,
    current: pickOrg(memberships, store.get(ORG_COOKIE)?.value),
    error: error?.message ?? null,
  };
}
