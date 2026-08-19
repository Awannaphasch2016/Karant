import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getT } from "@/lib/i18n/dictionary";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "@/lib/supabase/public-env";
import { roleEntry } from "@/lib/auth/clearance";
import { McpPanel, type ConnectionRow } from "./McpPanel";

export const dynamic = "force-dynamic";

/**
 * Pair an AI client with this corpus, without an administrator in the loop.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS PAGE HAS NO CLEARANCE CHECK
 * ---------------------------------------------------------------------------
 *
 * Everyone may connect, because connecting grants nothing. A connection mints
 * the caller's OWN access token, so a junior's MCP client is a junior — every
 * policy in 0001–0039 applies to it exactly as it does to this browser tab.
 * Gating the page would be theatre over a boundary the database already holds.
 *
 * What the page must do instead is SAY so, plainly, next to the button: the
 * reason to trust it is that role and clearance are read at query time, so the
 * moment an admin demotes someone every connection they hold narrows with them.
 */
export default async function McpPage() {
  const supabase = await createClient();
  const t = await getT();

  /* Row zero until 2026-08-06 — see src/lib/org/config.ts. */
  const { current: me } = await getCurrentOrg();

  /*
    `refresh_token` is absent on purpose and cannot be added: 0039 revokes
    SELECT on that column from `authenticated`, so asking for it here would
    fail the request rather than leak it. The list is metadata only.

    SCOPED TO ONE ORG, and it was not before. RLS limits these rows to the
    caller's own connections, so the unfiltered list was never a leak — it was
    every org's connections in one list, under a header naming a single org.
    A connection is issued FOR an org (0039), so it belongs on that org's page.
  */
  const { data: rows } = me
    ? await supabase
        .from("mcp_connections")
        .select("id, label, created_at, last_used_at, revoked_at, expires_at")
        .eq("org_id", me.org_id)
        .order("created_at", { ascending: false })
    : { data: [] };
  const entry = me?.role ? roleEntry(me.role as string) : undefined;

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-4xl mx-auto w-full">
      <header className="mb-6">
        <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
          {me?.org_name ?? ""}
        </div>
        <h1 className="text-2xl font-bold mt-1">{t("mcp.title")}</h1>
        <p className="k-muted text-sm max-w-2xl mt-2 leading-relaxed">{t("mcp.lede")}</p>
      </header>

      <McpPanel
        hasOrg={Boolean(me?.org_id)}
        orgName={(me?.org_name as string) ?? ""}
        roleLabel={entry ? t(entry.labelKey) : ((me?.role as string) ?? "")}
        clearance={Number(me?.clearance ?? 0)}
        visibleProjects={Number(me?.visible_projects ?? 0)}
        supabaseUrl={SUPABASE_URL()}
        supabaseKey={SUPABASE_PUBLIC_KEY()}
        /* Captcha is on for signInWithPassword on this project, not only for
           signup, so the step-up needs a token or Supabase refuses before the
           password is read. Read on the server: a site key is public, but a
           component cannot reach process.env. */
        turnstileSiteKey={process.env.TURNSTILE_SITE_KEY?.trim() || null}
        connections={(rows ?? []) as unknown as ConnectionRow[]}
      />
    </div>
  );
}
