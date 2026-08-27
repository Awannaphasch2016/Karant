"use server";

/**
 * Changing how much a run may spend on being reworked.
 *
 * prompt/CHAINS.md §6.4. The database is the authority — `set_rework_laps`
 * (`0072`) is the ONLY writer of `orgs.rework_laps`, checks admin-or-owner,
 * refuses agents, and refuses a value above the ceiling. This action carries
 * the request and turns a Postgres error into a sentence.
 *
 * -----------------------------------------------------------------------------
 * IT DOES NOT RE-IMPLEMENT THE RULES, AND IT DOES NOT SKIP THEM EITHER
 * -----------------------------------------------------------------------------
 *
 * No clearance check here. `can_manage_permissions` runs inside the function,
 * where it cannot be routed around by anything calling the RPC directly —
 * CLAUDE.md's rule that security is in the database. A check here as well would
 * be a second copy of a rule that drifts, and its only effect would be a nicer
 * message for a case the database already answers.
 *
 * What IS here is the range, and only to make the message better: the function
 * refuses out-of-range values regardless, but a Postgres exception string is
 * not what belongs beside a dropdown.
 *
 * -----------------------------------------------------------------------------
 * EVERY EXPORT IS ASYNC
 * -----------------------------------------------------------------------------
 *
 * CLAUDE.md: a `const` exported from a `"use server"` module builds nothing, and
 * `tsc` has nothing to say about it — typecheck passes and `npm run build`
 * fails. `REWORK_LAPS_CEILING` therefore stays in `v2-loop.ts`.
 */
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { getCurrentOrg } from "@/lib/org/current";
import { REWORK_LAPS_CEILING } from "@/lib/factory/v2-loop";

export type ReworkResult =
  | { ok: true; laps: number }
  | { ok: false; message: string };

export async function setReworkLaps(laps: number): Promise<ReworkResult> {
  const t = await getT();
  try {
    if (!Number.isInteger(laps) || laps < 0 || laps > REWORK_LAPS_CEILING) {
      return {
        ok: false,
        message: t("admin.rework.error.range", { max: REWORK_LAPS_CEILING }),
      };
    }

    const { current: me } = await getCurrentOrg();
    if (!me?.org_id) return { ok: false, message: t("admin.rework.error.noOrg") };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("set_rework_laps", {
      p_org_id: me.org_id as string,
      p_laps: laps,
    });

    if (error) {
      /*
        The function raises with a message written for a person — "changing the
        rework ceiling needs admin or owner" — so it is carried through rather
        than replaced. Replacing it would lose the distinction between "you may
        not" and "that number is out of range", which are different problems
        with different fixes.
      */
      return { ok: false, message: t("admin.rework.error.refused", { error: error.message }) };
    }

    /* The function RETURNS the stored value. Echoing the requested one back
       would report success for whatever was asked rather than whatever landed —
       the same reason every mutation in this codebase selects its row back. */
    return { ok: true, laps: Number(data) };
  } catch (err) {
    /* A throw inside a server action is a crash page, not a message. */
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}
