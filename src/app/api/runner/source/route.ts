import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { presign } from "@/lib/r2/sign";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "@/lib/supabase/public-env";

export const runtime = "nodejs";

/**
 * GET /api/runner/source?job=… — a short-lived URL for one job's archive.
 *
 * ---------------------------------------------------------------------------
 * THE ROUTE HOLDS NO POLICY
 * ---------------------------------------------------------------------------
 *
 * It asks `runner_job_source()` whether this principal may have this job's
 * archive, and that function answers with a key or raises. Every condition —
 * the job is claimed, by a live runner, belonging to this caller — lives in
 * `0052`, so there is nothing here to talk into widening.
 *
 * What the route adds is the one thing Postgres cannot do: sign an R2 URL. The
 * credentials for that never leave the server and never reach the runner.
 *
 * ---------------------------------------------------------------------------
 * NOT THE COOKIE CLIENT
 * ---------------------------------------------------------------------------
 *
 * A runner is a daemon, not a browser: it carries a bearer token and has no
 * cookies. `@/lib/supabase/server` is backed by `@supabase/ssr` and reads a
 * session out of the cookie jar, which for this caller is empty — so it would
 * act as nobody and the function would refuse.
 *
 * The publishable key is used with the caller's own JWT, so RLS and the
 * definer's own checks apply exactly as they would anywhere else. The
 * service-role key is banned from `src/` and is not the answer here.
 */
export async function GET(request: NextRequest) {
  const jobId = request.nextUrl.searchParams.get("job")?.trim();
  if (!jobId) {
    return NextResponse.json({ error: "job is required" }, { status: 400 });
  }

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "a bearer token is required" }, { status: 401 });
  }

  const db = createClient(SUPABASE_URL(), SUPABASE_PUBLIC_KEY(), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: key, error } = await db.rpc("runner_job_source", { p_job_id: jobId });
  if (error || !key) {
    /*
      One message for every refusal. Distinguishing "no such job" from "not
      yours" would turn this into an oracle for which job ids exist, and the
      caller can do nothing differently with either answer.
    */
    return NextResponse.json({ error: "no claimed job for this principal" }, { status: 403 });
  }

  /* Short-lived by default — long enough to download one archive on a poor
     connection, short enough that a URL in a log is dead before anyone reads it. */
  return NextResponse.json({ url: presign({ method: "GET", key: String(key) }) });
}
