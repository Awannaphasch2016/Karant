import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { presign } from "@/lib/r2/sign";
import { getT } from "@/lib/i18n/dictionary";

/**
 * A short-lived URL for one document's bytes, so the viewer can render it.
 *
 * ---------------------------------------------------------------------------
 * WHY THE DATABASE DECIDES, NOT THIS ROUTE
 * ---------------------------------------------------------------------------
 *
 * The select below runs as the SIGNED-IN USER. A document in another client's
 * project, or in a project above this user's clearance, simply is not returned —
 * RLS refuses by affecting zero rows, not by raising. So "not found" and "not
 * yours" are the same response here, deliberately: distinguishing them would
 * confirm the existence of a document the caller may not know about.
 *
 * There is no role check in this file on purpose. `CLAUDE.md`: build every route
 * as though the check did not exist, because the policy is the boundary and a
 * route check is courtesy.
 *
 * ---------------------------------------------------------------------------
 * WHY A PRESIGNED URL AND NOT A PROXY
 * ---------------------------------------------------------------------------
 *
 * A presigned URL is a CAPABILITY — whoever holds it can read that object until
 * it expires, with no further authentication. That is acceptable here and the
 * TTL is why: five minutes is longer than a page load and shorter than a shared
 * link is useful. Proxying the bytes through this server instead would put a
 * 140 MB corpus through a serverless function's memory for no security gain,
 * since the user is entitled to the file either way.
 *
 * `no-store`, because the URL inside the response expires and a cached copy
 * would hand a viewer a signature that has already lapsed.
 */

/** Five minutes: longer than a page load, shorter than a link worth passing on. */
const TTL_SECONDS = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await ctx.params;

  /*
    Checked before it reaches PostgREST. A malformed id would otherwise come
    back as a 22P02 cast error, which is a 500 dressed up as a database problem
    rather than what it is: a bad request.
  */
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, filename, mime, storage_key")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  if (!data.storage_key) {
    /*
      A manually entered document has a record and no bytes. Distinct from 404,
      because the viewer should say "this document has no file to display"
      rather than "this document does not exist".
    */
    return NextResponse.json({ error: t("api.noStoredFile") }, { status: 409 });
  }

  return NextResponse.json(
    {
      url: presign({ method: "GET", key: data.storage_key, ttlSeconds: TTL_SECONDS }),
      filename: data.filename,
      mime: data.mime,
      expiresInSeconds: TTL_SECONDS,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
