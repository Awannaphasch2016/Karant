import "server-only";
import type { Ctx } from "@/lib/api/ctx";

/**
 * Create a project — the ONE DOOR module (docs/adr/0006-one-door.md).
 * Lifted verbatim from `app/(app)/projects/actions.ts` on 2026-08-21; the
 * thin action there and `app/api/v1/projects/route.ts` both call this.
 */

export type CreateProjectResult = { ok: true; projectId: string } | { ok: false; message: string };

const UNIQUE_VIOLATION = "23505";
const RLS_VIOLATION = "42501";
const SLUG_ATTEMPTS = 5;

/** Longest ASCII slug kept from a name. Slugs are display ids, not keys. */
const SLUG_MAX_LEN = 40;

/**
 * A Thai project name yields no ASCII, so the slug falls back to a prefix plus
 * a random suffix. Same reasoning as `src/lib/org/onboarding.ts` — kept
 * separate rather than shared because the two scopes differ: an org slug is
 * globally unique, a project slug only within (org, client).
 */
function slugify(name: string, fallback: string): string {
  const ascii = name
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LEN);
  return ascii.length >= 2 ? ascii : fallback;
}

function withSuffix(base: string, attempt: number): string {
  if (attempt === 0) return base;
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Create a project, and the client it hangs off if that client is new.
 *
 * No clearance check here on purpose. `insert on projects` requires
 * `karant_clearance(org_id) >= 30`; a senior who calls this directly is
 * refused by Postgres, not by an `if` this file could get wrong. The UI hides
 * the form as a courtesy.
 */
export async function createProject(
  ctx: Ctx,
  input: {
    clientId?: string;
    newClientName?: string;
    projectName: string;
  },
): Promise<CreateProjectResult> {
  const { supabase, t } = ctx;
  const projectName = input.projectName.trim();
  if (projectName.length < 2) return { ok: false, message: t("act.project.nameTooShort") };
  if (projectName.length > 160) return { ok: false, message: t("act.project.nameTooLong") };

  /* Row zero until 2026-08-06 — see src/lib/org/config.ts. This one CREATES,
     so an arbitrary row meant a new project could land in an org the reader
     was not looking at, named for a client that org has never heard of.
     `ctx.getOrgId` is the cookie-narrowed org in the app and the caller's
     membership over a bearer token; null means no org either way. */
  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.project.noOrg") };

  // --- resolve the client -------------------------------------------------
  let clientId = input.clientId?.trim() || "";

  if (!clientId) {
    const clientName = (input.newClientName ?? "").trim();
    if (clientName.length < 2) return { ok: false, message: t("act.project.pickClient") };
    if (clientName.length > 160) return { ok: false, message: t("act.project.clientNameTooLong") };

    const base = slugify(clientName, "client");
    let inserted: string | null = null;

    for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
      const { data, error } = await supabase
        .from("clients")
        .insert({ org_id: orgId, name: clientName, slug: withSuffix(base, attempt) })
        .select("id")
        .single();

      if (!error) {
        inserted = data.id;
        break;
      }
      if (error.code === UNIQUE_VIOLATION) continue;
      if (error.code === RLS_VIOLATION)
        return { ok: false, message: t("act.project.noClientPermission") };
      return { ok: false, message: t("act.project.clientFailed", { error: error.message }) };
    }

    if (!inserted) return { ok: false, message: t("act.project.clientCollision") };
    clientId = inserted;
  }

  // --- create the project -------------------------------------------------
  /*
    NO `.select()` HERE, and the id is generated client-side. Both deliberate.

    PostgREST turns `.insert().select()` into `INSERT … RETURNING`, and RETURNING
    makes Postgres apply the SELECT policy to the new row. That policy is

      using (id = any(visible_project_ids()))

    and `visible_project_ids()` is STABLE, so inside the inserting statement it
    still sees the pre-statement snapshot — the row being created is not in it.
    The insert succeeds and the RETURNING is refused, surfacing as 42501, which
    `createProject` then reported as "you do not have permission … needs manager
    or above" to an OWNER with clearance 50.

    Measured 2026-07-31 against the live database:
      INSERT without RETURNING  → OK
      INSERT … RETURNING id     → 42501
      visible_project_ids()     → []

    It was never a permission problem, and it blocked EVERY project creation for
    every role, not just the first one in an org.

    Supplying the uuid ourselves means no RETURNING is needed: the value is
    already known. `projects.id` still defaults to gen_random_uuid() for anyone
    inserting without one.
  */
  const base = slugify(projectName, "project");

  for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
    const projectId = crypto.randomUUID();
    const { error } = await supabase.from("projects").insert({
      id: projectId,
      org_id: orgId,
      client_id: clientId,
      name: projectName,
      slug: withSuffix(base, attempt),
    });

    if (!error) {
      ctx.revalidate("/projects");
      return { ok: true, projectId };
    }

    if (error.code === UNIQUE_VIOLATION) continue;
    if (error.code === RLS_VIOLATION) {
      return {
        ok: false,
        message: t("act.project.noCreatePermission"),
      };
    }
    if (/violates foreign key/i.test(error.message)) {
      return { ok: false, message: t("act.project.clientGone") };
    }
    return { ok: false, message: t("act.project.createFailed", { error: error.message }) };
  }

  return { ok: false, message: t("act.project.nameCollision") };
}
