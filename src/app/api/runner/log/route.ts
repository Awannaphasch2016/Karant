import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { presign } from "@/lib/r2/sign";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "@/lib/supabase/public-env";

export const runtime = "nodejs";

/**
 * POST /api/runner/log — a short-lived URL to upload one job's log to.
 *
 * ---------------------------------------------------------------------------
 * THE ROUTE HOLDS NO POLICY, AND DOES NOT CHOOSE THE KEY
 * ---------------------------------------------------------------------------
 *
 * `runner_job_log()` (0059) decides whether this principal may write a log for
 * this job — claimed, by a live runner belonging to this caller — and DERIVES
 * the key from the job's own org and run. The route never sees a key from the
 * caller and could not pass one on if it did.
 *
 * That is the whole point of the split. 0049's `runner_post_result` accepted a
 * `p_log_key` verbatim, so a runner could have named an object in another
 * org's namespace and had Karant sign a read of it, inside the interface,
 * labelled as this job's log. A runner is a machine on somebody else's
 * premises executing model-written code; naming objects is not its job.
 *
 * What the route adds is the one thing Postgres cannot do: sign an R2 URL. The
 * credentials for that never leave the server and never reach the runner.
 *
 * ---------------------------------------------------------------------------
 * POST, NOT GET
 * ---------------------------------------------------------------------------
 *
 * It has a side effect — the key is reserved on the row — so it is not a GET.
 * The distinction matters here rather than being pedantry: a GET is what a
 * retry, a prefetch or a log-scraper repeats, and this one writes.
 */
export async function POST(request: NextRequest) {
  let jobId = "";
  try {
    const body = (await request.json()) as { job?: string };
    jobId = (body.job ?? "").trim();
  } catch {
    return NextResponse.json({ error: "a JSON body with `job` is required" }, { status: 400 });
  }
  if (!jobId) {
    return NextResponse.json({ error: "job is required" }, { status: 400 });
  }

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "a bearer token is required" }, { status: 401 });
  }

  /* Not the cookie client: a runner is a daemon carrying a bearer token and has
     no cookies, so `@/lib/supabase/server` would act as nobody. The publishable
     key with the caller's own JWT keeps RLS and the definer's checks exactly as
     they are everywhere else — the service-role key is banned from `src/`. */
  const db = createClient(SUPABASE_URL(), SUPABASE_PUBLIC_KEY(), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: key, error } = await db.rpc("runner_job_log", { p_job_id: jobId });
  if (error || !key) {
    /* One message for every refusal. Distinguishing "no such job" from "not
       yours" would make this an oracle for which job ids exist, and the caller
       can do nothing differently with either answer. */
    return NextResponse.json({ error: "no claimed job for this principal" }, { status: 403 });
  }

  return NextResponse.json({
    url: presign({ method: "PUT", key: String(key) }),
    key: String(key),
  });
}
