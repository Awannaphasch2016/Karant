import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getT } from "@/lib/i18n/dictionary";
import { LIVE_STATES } from "@/lib/factory/config";

export const dynamic = "force-dynamic";

/**
 * Every organisation you belong to, and what is on each factory floor.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS PAGE EXISTS AT ALL
 * ---------------------------------------------------------------------------
 *
 * `org_members` has primary key `(org_id, user_id)`, so multi-org has always
 * been true in the database. Until 2026-08-06 no screen admitted it — twelve
 * call sites took `whoami?.[0]` from a function with no `ORDER BY`. This is the
 * first page whose whole subject is the plural.
 *
 * WITH ONE MEMBERSHIP IT REDIRECTS. A list of one is a click that teaches
 * nothing, and the overwhelming majority of people are in exactly one org. The
 * page earns its place only when there is a choice to make.
 *
 * ---------------------------------------------------------------------------
 * IT DOES NOT SWITCH THE CURRENT ORG
 * ---------------------------------------------------------------------------
 *
 * Following a link here changes which floor you are LOOKING at, not which org
 * the rest of the app reports on — that is the `karant-org` cookie, set from the
 * sidebar. Conflating them would mean a glance at another floor silently
 * re-pointed `/admin` and `/upload`, which is the class of surprise the cookie
 * exists to prevent.
 */
export default async function FactoryIndexPage() {
  const supabase = await createClient();
  const t = await getT();
  const { memberships } = await getCurrentOrg();

  if (memberships.length === 0) redirect("/onboarding");

  /*
    `orgs` is readable only by members (0001), so this returns exactly the
    caller's organisations and the slug is not guessable from it. `karant_whoami`
    carries no slug, and a URL should be readable — hence the second query.
  */
  const [{ data: orgs }, { data: runs }, { data: switches }] = await Promise.all([
    supabase.from("orgs").select("id, slug, name").order("name"),
    /*
      One query for every org. `runs`' SELECT policy is
      `project_id = any(visible_project_ids())`, which spans every org the
      caller belongs to — the same org-blindness that made the old union counts
      wrong is exactly what makes one round trip correct here, because the rows
      are grouped by `org_id` below rather than summed across it.
    */
    supabase
      .from("runs")
      .select("id, org_id, status, spend_usd")
      .in("status", [...LIVE_STATES]),
    supabase.from("factory_switch").select("org_id, is_open"),
  ]);

  const closed = new Set(
    (switches ?? []).filter((s) => s.is_open === false).map((s) => s.org_id as string),
  );

  const byOrg = new Map<string, { live: number; waiting: number; spend: number }>();
  for (const r of runs ?? []) {
    const row = byOrg.get(r.org_id as string) ?? { live: 0, waiting: 0, spend: 0 };
    row.live += 1;
    if (r.status === "blocked_ask") row.waiting += 1;
    row.spend += Number(r.spend_usd ?? 0);
    byOrg.set(r.org_id as string, row);
  }

  const rows = (orgs ?? []).map((o) => ({
    id: o.id as string,
    slug: o.slug as string,
    name: o.name as string,
    isOpen: !closed.has(o.id as string),
    ...(byOrg.get(o.id as string) ?? { live: 0, waiting: 0, spend: 0 }),
  }));

  if (rows.length === 1) redirect(`/factory/${rows[0].slug}`);

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-4xl mx-auto w-full">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">{t("factory.title")}</h1>
        <p className="k-muted text-sm max-w-2xl mt-2 leading-relaxed">{t("factory.lede")}</p>
      </header>

      <div className="flex flex-col gap-3">
        {rows.map((o) => (
          <Link key={o.id} href={`/factory/${o.slug}`} className="k-card p-4 block">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <div className="font-semibold">{o.name}</div>
                <div className="k-mono text-[11px] k-muted mt-0.5">{o.slug}</div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {!o.isOpen && <span className="k-chip k-chip-crit">{t("factory.band.closed")}</span>}
                {o.waiting > 0 && (
                  <span className="k-chip k-chip-stale k-tabular">
                    {t("factory.waitingOnYou", { count: String(o.waiting) })}
                  </span>
                )}
                <span className="k-chip k-chip-quiet k-tabular">
                  {t("factory.onTheFloor", { count: String(o.live) })}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
