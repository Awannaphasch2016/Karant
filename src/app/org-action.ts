"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { ORG_COOKIE, ORG_COOKIE_MAX_AGE, type Membership } from "@/lib/org/config";

export type SwitchOrgResult = { ok: true } | { ok: false; message: string };

/**
 * Remember which organisation the interface is showing.
 *
 * ---------------------------------------------------------------------------
 * A SERVER ACTION, FOR THE SAME REASON THE LOCALE IS ONE
 * ---------------------------------------------------------------------------
 *
 * The cookie is read on the SERVER, in the app layout, to pick the org every
 * page reports on. Writing it from the browser and calling `router.refresh()`
 * would usually work and would sometimes not — the refresh can be served from
 * a router cache populated before the cookie changed, so the page comes back
 * showing the previous organisation and pressing the control again appears to
 * do nothing. Writing it here makes the write and the re-render one round trip.
 *
 * ---------------------------------------------------------------------------
 * THE MEMBERSHIP CHECK HERE IS COURTESY. `pickOrg` IS THE REAL ONE.
 * ---------------------------------------------------------------------------
 *
 * Refusing to write an org the caller does not belong to costs one RPC and
 * turns a silent no-op into a sentence on screen — worth it, because the most
 * likely cause is a stale tab belonging to someone whose membership was just
 * revoked, and "nothing happened" is the least useful thing to show them.
 *
 * It is NOT what makes this safe. Every read narrows the cookie against
 * `karant_whoami()` again through `pickOrg`, so a value written by any other
 * means — devtools, a crafted request, a membership removed one second after
 * this check passed — resolves to the fallback rather than to access. The
 * cookie is not `httpOnly` precisely because it guards nothing: RLS decides
 * what any of these organisations will actually hand over.
 */
export async function setCurrentOrg(orgId: string): Promise<SwitchOrgResult> {
  const t = await getT();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("karant_whoami");
  if (error) return { ok: false, message: t("org.switchFailed") };

  const rows = (data ?? []) as Membership[];
  if (!rows.some((m) => m.org_id === orgId)) {
    return { ok: false, message: t("org.notAMember") };
  }

  const store = await cookies();
  store.set(ORG_COOKIE, orgId, {
    path: "/",
    maxAge: ORG_COOKIE_MAX_AGE,
    sameSite: "lax",
    httpOnly: false,
  });
  return { ok: true };
}
