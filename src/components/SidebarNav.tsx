"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n/provider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { OrgSwitcher } from "@/components/OrgSwitcher";
import type { Membership } from "@/lib/org/config";

type NavItem = {
  href: string;
  /**
   * A key into `src/messages/*.json`, not a label.
   *
   * The literal used to live here, which made this array the one place an
   * English string could not be translated without moving it. A key costs one
   * indirection and buys the whole nav in both languages.
   */
  labelKey: string;
  show: (p: Perms) => boolean;
  /** The sprint that builds this route. Anything past S1 has no page yet. */
  sprint: string;
};
/**
 * Every field here comes straight from `karant_whoami()`, which derives them
 * from `role_rank()` server-side. No threshold is re-derived in TypeScript —
 * a `clearance >= 30` here would be a second copy of a number the database
 * already owns, and the two would drift the first time a rung moved.
 */
type Perms = {
  canAnswerAsks: boolean;
  canSeeCosts: boolean;
  canManagePeople: boolean;
};

/**
 * `sprint` is not decoration. A link to a route that does not exist yet renders
 * a 404 the user has to interpret, so unbuilt entries stay visible — the shape
 * of the product is worth showing — but are inert and say which sprint builds
 * them. Delete the `sprint` marker when the page lands, not before.
 */
/*
  TWO GROUPS, NOT ELEVEN ROWS — docs/ui-redesign/plan.html ("The sidebar"),
  restored 2026-08-29 after the chain merge's take-theirs displaced it (the
  record is on #85; the work is #91). WORK is what people come here to do;
  COMPANY SETTINGS supports it, collapsed by default.

  Gone from the top level, per the design: /upload (belongs to a project's
  Documents tab), /agents, /factory, /factory-v2, /chains (engine rooms —
  workflows are entered from the project workspace). EVERY old URL keeps
  answering; only the shell stopped advertising them. The former top-level
  /asks entry is replaced by /waiting, the one page that shows every kind of
  waiting (attention.ts), as the design specified.
*/
/*
  `/decisions` and `/pane` JOINED THIS LIST after the 2026-09-12 path audit.

  Both shipped as full production pages — #97's decision inbox and #96's
  coordination pane — and neither was linked from anywhere in the product. A
  page that only opens if you already know its URL is not shipped, it is
  installed; the redesign's argument for a small sidebar was about ENGINE ROOMS
  (/agents, /factory-v2, /chains, /upload), which are entered through the work
  they belong to. These two are not engine rooms: they are the "what is waiting
  on me" surfaces, which is what this group is for.

  Their labels are the pages' OWN titles rather than new `nav.*` keys. Both are
  already translated in en.json and th.json, and a second string for the same
  destination is a second thing to keep in step — the nav saying one word and
  the page heading another is how a reader stops trusting either.
*/
const WORK_NAV: NavItem[] = [
  { href: "/projects", labelKey: "nav.projects", show: () => true, sprint: "S1" },
  /* Every kind of waiting, every project — RLS scopes the list, so the link
     shows for everyone; a junior's waiting is a junior's projects. */
  { href: "/waiting", labelKey: "nav.asks", show: () => true, sprint: "S5" },
  { href: "/decisions", labelKey: "decisions.title", show: () => true, sprint: "S5" },
  { href: "/ask", labelKey: "nav.ask", show: () => true, sprint: "S5" },
  { href: "/pane", labelKey: "pane.title", show: () => true, sprint: "S6" },
];
const SETTINGS_NAV: NavItem[] = [
  // Admin and owner only — a manager never sees this link, and would be
  // refused by the database even if they did.
  { href: "/admin/members", labelKey: "nav.members", show: (p) => p.canManagePeople, sprint: "S1" },
  { href: "/admin", labelKey: "nav.admin", show: (p) => p.canManagePeople, sprint: "S1" },
  { href: "/usage", labelKey: "nav.usage", show: (p) => p.canSeeCosts, sprint: "S6" },
  /*
    Everyone may pair a client: a connection mints the caller's OWN token, so it
    grants nothing RLS would not already allow. 0039.
  */
  { href: "/mcp", labelKey: "nav.mcp", show: () => true, sprint: "S8" },
];
const NAV: NavItem[] = [...WORK_NAV, ...SETTINGS_NAV];

/**
 * Routes that exist on disk today. Everything else renders inert.
 *
 * BY HREF, not by sprint. This was `new Set(["S1"])` and gated on the sprint
 * marker, which broke the moment S2 shipped `/upload`: the page existed, the
 * link rendered dead with an "S2" badge next to it, and the only way to reach
 * the feature was to type the URL.
 *
 * The sprint-level form is also wrong in the other direction, and would have
 * failed silently. S5 builds two entries — `/ask` and `/asks` — so the day the
 * first lands, adding "S5" here would light up a link to a route that does not
 * exist and hand the user a 404 to interpret. A sprint is not a deployment unit.
 *
 * `sprint` stays on each item, but only as the badge shown on unbuilt entries.
 */
const BUILT = new Set([
  "/factory-v2",
  "/chains",
  /* /waiting landed with the workspace redesign (attention.ts) — the page
     the design's sidebar row always pointed at. */
  "/waiting",
  "/projects",
  "/upload",
  "/agents",
  "/admin/members",
  "/admin",
  /*
    `/ask` landed 2026-08-03. `/asks` deliberately did NOT — it is the queue of
    questions routed to a person, a different page that does not exist on disk,
    and the comment above predicted this exact moment: a sprint is not a
    deployment unit, so the two entries light up separately.

    Adding a route here without the page is worse than leaving it dark. A dead
    link that looks alive hands the user a 404 to interpret; a link that says
    "not built yet — lands in sprint S5" tells them the truth.
  */
  "/ask",
  /* `/usage` landed 2026-08-03, reading `usage_ledger` directly. */
  "/usage",
  /*
    `/asks` landed 2026-08-03 as the READ-ONLY view S6 asks for. The table has
    no rows — nothing raises an ask until Phase 2 — and the page says so. It is
    built now for the reason the sprint gives: an agent stopping to ask a human
    should not be the first time anyone sees that screen.
  */
  "/asks",
  /* `/mcp` landed 2026-08-06 — self-service MCP credentials (0039). */
  "/mcp",
  /* Both on disk since #97 and #96; listed here only on 2026-09-12, when the
     audit found that nothing linked to either. */
  "/decisions",
  "/pane",
  /*
    `/factory` IS NOT HERE, and the entry that used to be was wrong from
    `2bfd2ac`. That commit cut Factory V1 and deleted `factory/page.tsx` with
    it, so the floor this set claimed existed has not been on disk since. It
    stayed listed because nothing in NAV points at `/factory` any more — the
    dead claim could not light a dead link, which is exactly why it survived.

    This set's contract is "routes that exist on disk today". An entry nobody
    reads is still a false statement in the one place a future nav item would
    consult before deciding whether its link is safe to render.
  */
]);

/**
 * Paths that belong to a nav item even though they do not start with its href.
 *
 * CHAINS.md §14 put chains and V2 runs UNDERNEATH `/factory/[orgSlug]`, because
 * the org has to be in the URL and that was already the org-scoped root. The
 * consequence for this component is that `/factory/acme/chains/…` starts with
 * `/factory` — so the FACTORY link lit up while a person was looking at a
 * chain, on the exact screen where the two machines are easiest to confuse.
 * Measured 2026-08-23: it is what made somebody ask why their V2 chain was
 * "in Factory V1".
 *
 * The floor is not V1, and it never was — `/factory` counts runs from BOTH
 * machines and filters by no engine at all. But a link that lights when you are
 * elsewhere is telling you something untrue whatever it is called.
 */
const CLAIMED: { href: string; test: RegExp }[] = [
  /*
    With the engine rooms out of the shell, their pages claim PROJECTS — a
    chain, a run, an upload all happen TO a project, and a shell that lights
    nothing tells the reader they left the product. Interim until #91 moves
    these routes under /projects/[id]; the 2026-08-23 lesson (a lit link must
    not lie) is preserved by lighting the truthful ancestor, not a sibling.
  */
  /* `pane` IS GONE FROM THIS LIST, and it had to go the moment /pane became a
     nav item of its own. A claim beats a prefix in `activeHref`, so leaving it
     here would light PROJECTS while the reader is standing on the coordination
     pane — the exact failure the comment above this array records, in the same
     component, for the same reason. */
  { href: "/projects", test: /^\/(factory|factory-v2|chains|agents|upload|asks)(\/|$)/ },
];

/**
 * WHICH ONE item owns this path. One, because two highlights are no answer.
 *
 * A claim beats a prefix, and among prefixes the LONGEST wins. That second rule
 * fixes something the previous comment claimed was already fixed: it said
 * requiring a `/` stopped `/admin` and `/admin/members` both lighting on the
 * latter. It does not — `"/admin/members".startsWith("/admin/")` is true — so
 * both have been lit the whole time. The `/` only ever stopped `/admin-archive`
 * matching, which is a different bug.
 */
function activeHref(pathname: string, hrefs: readonly string[]): string | null {
  for (const c of CLAIMED) if (c.test.test(pathname)) return c.href;
  let best: string | null = null;
  for (const href of hrefs) {
    const hit = pathname === href || pathname.startsWith(`${href}/`);
    if (hit && (best === null || href.length > best.length)) best = href;
  }
  return best;
}

export function SidebarNav({
  userEmail,
  canAnswerAsks,
  canSeeCosts,
  canManagePeople,
  openAsks,
  memberships,
  currentOrgId,
}: {
  userEmail: string;
  canAnswerAsks: boolean;
  canSeeCosts: boolean;
  canManagePeople: boolean;
  openAsks: number;
  memberships: Membership[];
  currentOrgId: string | undefined;
}) {
  const perms: Perms = { canAnswerAsks, canSeeCosts, canManagePeople };
  /*
    COLLAPSED BY DEFAULT, REMEMBERED — docs/ui-redesign/plan.html: settings
    support the work and must not compete with it. localStorage, not a cookie:
    this is per-device ergonomics carrying no authority, and the server never
    needs to know. Hydration-safe: first paint always renders collapsed, the
    effect then applies the remembered choice.
  */
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    try { setSettingsOpen(localStorage.getItem("karant-nav-settings") === "open"); } catch { /* private mode */ }
  }, []);
  function toggleSettings() {
    setSettingsOpen((v) => {
      try { localStorage.setItem("karant-nav-settings", v ? "closed" : "open"); } catch { /* private mode */ }
      return !v;
    });
  }
  /* Computed ONCE for the whole nav: "which item owns this path" is a
     question about the SET, and asking it per item is what allowed two
     answers. */
  const active = activeHref(usePathname() ?? "", NAV.map((n) => n.href));
  const t = useT();
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    /*
      STAYS PUT WHILE THE PAGE SCROLLS.

      `sticky`, not `fixed`: fixed takes the sidebar out of flow, and `main`
      would then need a hard-coded left margin matching `md:w-60` — two numbers
      that must agree forever, and the day one moved the content would sit
      under the nav. Sticky keeps it a flex item, so the column it occupies is
      still real.

      `md:self-start` is load-bearing. A flex row stretches its children to the
      container height by default, and a stretched element has no room to move
      within its own box, so `sticky` silently does nothing. This was the whole
      bug. `md:h-screen` then bounds it and `md:overflow-y-auto` lets the nav
      scroll inside itself rather than clipping if the list ever outgrows the
      viewport.

      Sticky on mobile too, where the nav is a horizontal strip at the top and
      the same argument applies.
    */
    <aside className="k-sidebar md:w-60 flex md:flex-col overflow-x-auto md:overflow-y-auto shrink-0 sticky top-0 z-20 md:h-screen md:self-start">
      <div className="hidden md:block px-5 pt-6 pb-4">
        <div className="font-bold text-lg leading-tight">{t("app.name")}</div>
        <div className="k-mono text-[10px] mt-1" style={{ color: "var(--nav-fg-dim)" }}>
          {t("app.tagline")}
        </div>
        {/*
          Under the wordmark, not down with sign-out where the language switcher
          lives. Language is a preference that applies to every organisation;
          this one changes what every number on every page is COUNTING, so it
          belongs where the reader looks to answer "where am I".
        */}
        <OrgSwitcher memberships={memberships} currentOrgId={currentOrgId} className="mt-3" />
      </div>

      <nav className="flex md:flex-col flex-1">
        {/*
          show() hides links a user cannot use. PRESENTATION ONLY — typing the
          URL still works, and it must, because the real refusal happens in RLS.
          Every page re-checks server-side, and even with that check deleted the
          database still returns nothing.
        */}
        {(() => {
          const renderItem = ({ href, labelKey, sprint }: NavItem) => {
            const built = BUILT.has(href);
            const body = (
              <>
                <span>{t(labelKey)}</span>
                {built && href === "/waiting" && openAsks > 0 && (
                  <span className="k-chip k-chip-stale k-tabular">{openAsks}</span>
                )}
                {!built && (
                  <span className="k-mono text-[10px]" style={{ color: "var(--nav-fg-dim)" }}>
                    {sprint}
                  </span>
                )}
              </>
            );
            const className =
              "k-nav px-5 py-3 text-sm flex items-center justify-between gap-2 whitespace-nowrap";
            if (!built) {
              return (
                <span
                  key={href}
                  className={className}
                  style={{ opacity: 0.45, cursor: "not-allowed" }}
                  title={t("nav.notBuilt", { sprint })}
                  aria-disabled="true"
                >
                  {body}
                </span>
              );
            }
            return (
              <Link
                key={href}
                href={href}
                className={`${className} ${href === active ? "active" : ""}`}
              >
                {body}
              </Link>
            );
          };
          const groupHeader = (label: string) => (
            <div
              className="hidden md:block px-5 pt-4 pb-1 k-mono text-[10px] uppercase tracking-widest"
              style={{ color: "var(--nav-fg-dim)" }}
            >
              {label}
            </div>
          );
          const settingsItems = SETTINGS_NAV.filter((n) => n.show(perms));
          return (
            <>
              {groupHeader(t("nav.groupWork"))}
              {WORK_NAV.filter((n) => n.show(perms)).map(renderItem)}
              {settingsItems.length > 0 && (
                <>
                  {/* The header doubles as the disclosure control on md+; the
                      mobile strip renders every item flat — grouping is a
                      column affordance and a horizontal strip has no column. */}
                  <button
                    type="button"
                    onClick={toggleSettings}
                    aria-expanded={settingsOpen}
                    className="hidden md:flex items-center gap-1.5 px-5 pt-5 pb-1 k-mono text-[10px] uppercase tracking-widest cursor-pointer bg-transparent border-0 text-left w-full"
                    style={{ color: "var(--nav-fg-dim)" }}
                  >
                    <span aria-hidden="true">{settingsOpen ? "▾" : "▸"}</span>
                    <span>{t("nav.groupSettings")}</span>
                  </button>
                  <div className={settingsOpen ? "md:contents" : "md:hidden"}>
                    <div className="flex md:flex-col md:contents">
                      {settingsItems.map(renderItem)}
                    </div>
                  </div>
                </>
              )}
            </>
          );
        })()}
      </nav>

      {/*
        ON MOBILE THE FOOTER IS NOT RENDERED, so the switcher is repeated here.

        The nav collapses to a horizontal strip below `md` and the whole
        `hidden md:block` footer goes with it — which left a phone user with no
        way to change language at all. One control in two places is worth less
        than the alternative was: a reader who cannot read the interface and
        cannot reach the thing that fixes that.

        `shrink-0` so it keeps its width in the scrolling strip, and a left rule
        so it reads as a separate control rather than another nav item.
      */}
      <div
        className="md:hidden flex items-center gap-2 px-3 shrink-0"
        style={{ borderLeft: "1px solid #2c3f34" }}
      >
        {/* Repeated for the same reason as the language switcher below: the
            whole `hidden md:block` header goes away under `md`, and a phone
            user would otherwise have no way to change organisation at all. */}
        <OrgSwitcher memberships={memberships} currentOrgId={currentOrgId} />
        <LanguageSwitcher />
      </div>

      {/*
        The language switcher sits with sign-out rather than in the page header.

        It belongs to the SESSION, not to any one screen: it is set rarely, it
        applies everywhere, and putting it in a header would mean repeating it on
        every page or picking one page to own it. This block is already where the
        who-am-I decisions live.
      */}
      <div className="hidden md:block px-5 py-4">
        <LanguageSwitcher className="mb-3" />
        <div className="k-mono text-[10px] mb-2 truncate" style={{ color: "var(--nav-fg-dim)" }}>
          {userEmail}
        </div>
        <button
          onClick={signOut}
          className="k-btn-ghost text-xs px-3 py-1.5 w-full"
          style={{ color: "var(--nav-fg)", borderColor: "#2c3f34" }}
        >
          {t("nav.signOut")}
        </button>
      </div>
    </aside>
  );
}
