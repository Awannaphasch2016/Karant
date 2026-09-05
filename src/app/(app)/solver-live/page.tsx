/*
  PROTOTYPE — /solver-live: the #71 scenario over a REAL Factory V2 run.

  The top rung of the real-vs-staged ladder, beside /solver-showcase (the
  scripted bottom rung): Send creates a real `runs` row, every station is a
  real metered model call through the same server actions /factory-v2 uses,
  surface resolutions are real `run_events` writes, choices are appended to
  the brief later stations receive (they STEER the build), Verify's incident
  is whatever Verify actually found, and Accept packages a real archive.

  No new backend: this page is a chat-shaped driver over factory-v2/actions.
  Dev-only like its sibling; strings hard-coded prototype-style (must move to
  messages/ before any merge). A run here costs real model money and, in
  development, Execute's output is built locally by local-build.ts — registry
  scripts run as whoever started the server.
*/

import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LiveClient } from "./LiveClient";

export const dynamic = "force-dynamic";

export default async function SolverLivePage() {
  if (process.env.NODE_ENV === "production") notFound();

  const supabase = await createClient();
  /* Only the projects RLS already lets this person see — same as /factory-v2. */
  const { data: projectRows } = await supabase
    .from("projects")
    .select("id, name")
    .order("name");

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-lg font-semibold">/solver — Decision Surfaces over a live Factory V2 run</h1>
        <p className="text-sm k-muted">
          Prototype. Everything below is real: the runs row, the station model calls (metered),
          the decision events, the archive. Your surface choices are fed to later stations, so
          they steer what gets built. Watch the run on /agents while it walks.
        </p>
      </div>
      <LiveClient projects={(projectRows ?? []).map((p) => ({ id: p.id as string, name: p.name as string }))} />
    </div>
  );
}
