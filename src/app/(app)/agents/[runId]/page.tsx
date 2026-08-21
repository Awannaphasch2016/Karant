import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Retired 2026-08-21 by the workspace redesign (docs/ui-redesign/plan.html).
 * This page was a read-only event feed for one run; the project conversation
 * at /projects/[id]/workflows/[runId] renders the same rows as a thread. The
 * URL keeps answering so links in issues and messages do not rot.
 *
 * RLS decides visibility: a run the caller may not read comes back as no row,
 * and that is a 404 — not a redirect that would confirm the id exists.
 */
export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const supabase = await createClient();
  const { data: run } = await supabase.from("runs").select("id, project_id").eq("id", runId).maybeSingle();
  if (!run) notFound();
  redirect(`/projects/${run.project_id}/workflows/${run.id}`);
}
