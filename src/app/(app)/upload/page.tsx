import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { UploadPanel } from "./UploadPanel";
import { getT } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * Upload — SPRINTS.md S2.
 *
 * The project list is read here, under RLS, so the picker can only ever offer
 * projects the caller can reach. That is presentation, not enforcement: both
 * `/api/uploads/init` and `/api/uploads/complete` re-check the project against
 * `visible_project_ids()` on every call, and a request naming a project outside
 * that set is refused by the database whatever this page rendered.
 *
 * Build every page as though the route check did not exist.
 */
export default async function UploadPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project: preselected } = await searchParams;
  const supabase = await createClient();
  const t = await getT();

  /* Row zero until 2026-08-06 — see src/lib/org/config.ts. */
  const { current: me } = await getCurrentOrg();
  if (!me) redirect("/onboarding");

  /*
    SCOPED TO ONE ORG, and it was not before. RLS limits this to projects the
    reader may see, so the unfiltered list was never a leak — it was every org's
    projects in one picker, with nothing on screen saying which was which. Two
    orgs with a project called "Phase 2" would render two identical options.
  */
  const { data: projects } = await supabase
    .from("projects")
    .select("id, name")
    .eq("org_id", me.org_id)
    .order("name");

  /*
    THE `?project=` PARAM IS RESOLVED HERE, AGAINST THE LIST ABOVE — issue #16.

    It arrives in a query string, so it is untrusted input, and it is never
    handed on as an id to trust. It is looked up in the org-scoped, RLS-scoped
    list this page already read, and what comes back is a row or nothing. An id
    from another organisation, an id for a project this reader may not see, and
    an id for no project at all all resolve to nothing — and they resolve to
    nothing in exactly the same way, so the page never distinguishes "not yours"
    from "does not exist".

    None of this is the enforcement. `/api/uploads/init` and
    `/api/uploads/complete` re-check against `visible_project_ids()` on every
    call. This is about not AIMING the upload at the wrong project in the first
    place, which the database cannot do for us: every project in the caller's
    own visible set passes that check, and different clients inside one
    organisation is the case the product is built around.
  */
  const resolved = (projects ?? []).find((p) => p.id === preselected) ?? null;

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <header className="mb-6">
        <div
          className="k-mono text-[11px] tracking-wider uppercase"
          style={{ color: "var(--verify)" }}
        >
          {me.org_name}
        </div>
        <h1 className="text-2xl font-bold mt-1">{t("upload.pageTitle")}</h1>
        {/*
          THE PROJECT IS THE PAGE'S SUBJECT, not merely a value in a dropdown.
          A reader who arrived from a project sees that project named up here;
          a reader who arrived from anywhere else sees no name, which is the
          honest rendering of "nothing has been chosen yet".
        */}
        {resolved && (
          <p className="text-sm mt-1.5" style={{ color: "var(--verify)" }}>
            {t("upload.intoProjectLead")} <b lang="th">{resolved.name}</b>
          </p>
        )}
        <p className="k-muted text-sm max-w-2xl mt-2 leading-relaxed">{t("upload.pageLede")}</p>
      </header>

      <UploadPanel projects={projects ?? []} initialProjectId={resolved?.id} />
    </div>
  );
}
