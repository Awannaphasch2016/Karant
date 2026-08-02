import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UploadPanel } from "./UploadPanel";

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
export default async function UploadPage() {
  const supabase = await createClient();

  const { data: whoami } = await supabase.rpc("karant_whoami");
  const me = whoami?.[0];
  if (!me) redirect("/onboarding");

  const { data: projects } = await supabase
    .from("projects")
    .select("id, name")
    .order("name");

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <header className="mb-6">
        <div
          className="k-mono text-[11px] tracking-wider uppercase"
          style={{ color: "var(--verify)" }}
        >
          {me.org_name}
        </div>
        <h1 className="text-2xl font-bold mt-1">Add documents</h1>
        <p className="k-muted text-sm max-w-2xl mt-2 leading-relaxed">
          Files are hashed in your browser before anything is uploaded, so a file this
          organisation already holds costs one request instead of one upload — and is reported by
          name rather than silently skipped.
        </p>
      </header>

      <UploadPanel projects={projects ?? []} />
    </div>
  );
}
