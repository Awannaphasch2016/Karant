"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  /** The sprint that builds this route. Anything not in BUILT has no page yet. */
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
 * TWO GROUPS, NOT ELEVEN ROWS — docs/ui-redesign/plan.html, "The sidebar".
 *
 * WORK is what a person comes here to do. COMPANY SETTINGS is what they set
 * once and rarely revisit, so it is collapsed by default. Gone from the top
 * level: Add documents (it belongs to a project), Running agents (a project's
 * workflows), Factory and Factory V2 (lines you start INSIDE a project). The
 * routes still exist; only the links moved.
 *
 * `sprint` is not decoration. A link to a route that does not exist yet renders
 * a 404 the user has to interpret, so unbuilt entries stay visible but inert
 * and say which sprint builds them.
 */
const WORK: NavItem[] = [
  { href: "/projects", labelKey: "nav.projects", show: () => true, sprint: "S1" },
  /*
    Every kind of waiting, every project: an open ask, a stage a gate-holder
    has not opened, a decision a station is paused on. Gated on the same
    permission the old `/asks` link used — the page itself adds no filter,
    RLS decides what comes back.
  */
  { href: "/waiting", labelKey: "nav.asks", show: (p) => p.canAnswerAsks, sprint: "S5" },
  { href: "/ask", labelKey: "nav.ask", show: () => true, sprint: "S5" },
];

const SETTINGS: NavItem[] = [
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

/**
 * Routes that exist on disk today. Everything else renders inert.
 *
 * BY HREF, not by sprint. This was `new Set(["S1"])` and gated on the sprint
 * marker, which broke the moment S2 shipped `/upload`: the page existed, the
 * link rendered dead with an "S2" badge next to it, and the only way to reach
 * the feature was to type the URL. A sprint is not a deployment unit.
 */
const BUILT = new Set([
  "/projects",
  "/ask",
  /* `/usage` landed 2026-08-03, reading `usage_ledger` directly. */
  "/usage",
  /*
    `/waiting` replaces `/asks` (which now redirects to it). It lists every
    workflow waiting on a person, not only the rows of one table.
  */
  "/waiting",
  "/admin/members",
  "/admin",
  /* `/mcp` landed 2026-08-06 — self-service MCP credentials (0039). */
  "/mcp",
]);

/** Where the disclosure state is remembered between visits. */
const SETTINGS_OPEN_KEY = "karant-nav-settings";

/**
 * Exact match, or a real path segment below it.
 *
 * A plain `startsWith` lit BOTH `/admin` and `/admin/members` while on the
 * latter — two highlighted nav items and no way to tell where you are. It also
 * would have matched a hypothetical `/admin-archive`, which is not a child at
 * all. Requiring the `/` makes it a segment boundary rather than a prefix.
 */
function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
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
  /** Workflows waiting on a person in the current org — `countWaiting()`. */
  openAsks: number;
  memberships: Membership[];
  currentOrgId: string | undefined;
}) {
  const perms: Perms = { canAnswerAsks, canSeeCosts, canManagePeople };
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();

  /*
    OPEN ON THE SERVER WHEN THE READER IS INSIDE IT. localStorage does not exist
    during server render, so a remembered "open" can only apply after
    hydration — but an active item hidden inside a closed group would mean the
    first paint shows no highlight at all on /admin. The path is known on both
    sides, so it decides the initial state; the stored preference is applied in
    an effect and only ever widens it.
  */
  const insideSettings = SETTINGS.some((n) => isActive(pathname, n.href));
  const [settingsOpen, setSettingsOpen] = useState(insideSettings);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(SETTINGS_OPEN_KEY) === "1") setSettingsOpen(true);
    } catch {
      /* storage disabled — the path-derived default stands */
    }
  }, []);
  function toggleSettings() {
    const next = !settingsOpen;
    setSettingsOpen(next);
    try {
      window.localStorage.setItem(SETTINGS_OPEN_KEY, next ? "1" : "0");
    } catch {
      /* not remembered, still toggled */
    }
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  /*
    show() hides links a user cannot use. PRESENTATION ONLY — typing the URL
    still works, and it must, because the real refusal happens in RLS. Every
    page re-checks server-side, and even with that check deleted the database
    still returns nothing.
  */
  function renderItems(items: NavItem[]) {
    return items
      .filter((n) => n.show(perms))
      .map(({ href, labelKey, sprint }) => {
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
            className={`${className} ${isActive(pathname, href) ? "active" : ""}`}
          >
            {body}
          </Link>
        );
      });
  }

  const groupHeading =
    "hidden md:block px-5 pt-4 pb-1 text-[10px] uppercase tracking-wider k-mono";
  const visibleSettings = SETTINGS.filter((n) => n.show(perms));

  return (
    /*
      STAYS PUT WHILE THE PAGE SCROLLS.

      `sticky`, not `fixed`: fixed takes the sidebar out of flow, and `main`
      would then need a hard-coded left margin matching `md:w-60` — two numbers
      that must agree forever. `md:self-start` is load-bearing: a flex row
      stretches its children, and a stretched element has no room to move
      within its own box, so `sticky` silently does nothing. `md:h-screen`
      bounds it and `md:overflow-y-auto` lets the nav scroll inside itself.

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
          this one changes what every number on every page is COUNTING.
        */}
        <OrgSwitcher memberships={memberships} currentOrgId={currentOrgId} className="mt-3" />
      </div>

      <nav className="flex md:flex-col flex-1">
        <div className={groupHeading} style={{ color: "var(--nav-fg-dim)" }}>
          {t("nav.groupWork")}
        </div>
        {renderItems(WORK)}

        {visibleSettings.length > 0 && (
          <>
            {/*
              Disclosure on desktop only. The mobile strip is a flat
              continuation: a collapsed group inside a horizontally scrolling
              row would hide four links behind a chevron nobody expects there.
            */}
            <button
              type="button"
              onClick={toggleSettings}
              aria-expanded={settingsOpen}
              aria-controls="k-nav-settings"
              className={`${groupHeading} w-full text-left flex items-center justify-between gap-2 cursor-pointer`}
              style={{ color: "var(--nav-fg-dim)", background: "none", border: 0 }}
            >
              <span>{t("nav.groupSettings")}</span>
              <span aria-hidden="true">{settingsOpen ? "▾" : "▸"}</span>
            </button>
            <div
              id="k-nav-settings"
              className={settingsOpen ? "flex md:flex md:flex-col" : "flex md:hidden"}
            >
              {renderItems(SETTINGS)}
            </div>
          </>
        )}
      </nav>

      {/*
        ON MOBILE THE FOOTER IS NOT RENDERED, so the switchers are repeated here.
        One control in two places is worth less than the alternative was: a
        reader who cannot read the interface and cannot reach the thing that
        fixes that.
      */}
      <div
        className="md:hidden flex items-center gap-2 px-3 shrink-0"
        style={{ borderLeft: "1px solid #2c3f34" }}
      >
        <OrgSwitcher memberships={memberships} currentOrgId={currentOrgId} />
        <LanguageSwitcher />
      </div>

      {/*
        The language switcher sits with sign-out rather than in the page header.
        It belongs to the SESSION, not to any one screen.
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
