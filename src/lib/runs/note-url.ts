import "server-only";
import type { Ctx } from "@/lib/api/ctx";
import { downloadUrl } from "@/lib/factory/engine";
import { ARCHIVE_MEDIA_TYPE } from "@/lib/factory/formats";
import { stationNotePrefix } from "@/lib/factory/v2-model";

/**
 * A FRESH LINK TO ONE STATION'S NOTE — the ONE DOOR module (ADR-0006).
 *
 * -----------------------------------------------------------------------------
 * REPORTED 2026-09-11: "This station's note could not be read."
 * -----------------------------------------------------------------------------
 *
 * A note is an R2 object reached by a presigned URL, and `PRESIGN_TTL_SECONDS`
 * is fifteen minutes. Those URLs were minted when the PAGE RENDERED, so the
 * clock started before the reader had done anything. A chain page is precisely
 * the page somebody leaves open — that is how you watch a chain run — so past
 * fifteen minutes every station note failed with an expired signature, and the
 * screen reported it as unreadable. The note was always fine. The link had aged.
 *
 * Signing at RENDER time was the defect. This signs at CLICK time: the browser
 * asks for a link the moment it needs one, and it is used within milliseconds.
 * A longer TTL was the other option and is the wrong one — a presigned URL is a
 * bearer capability over an object, so widening its life widens the window in
 * which a leaked link works. The fix is to shorten the gap between minting and
 * using, not to lengthen the life.
 *
 * -----------------------------------------------------------------------------
 * WHY THE KEY IS LOOKED UP AND NEVER ACCEPTED FROM THE CALLER
 * -----------------------------------------------------------------------------
 *
 * This takes a run id and a station NUMBER. It does not take an r2 key. Signing
 * whatever key a caller sends would turn this route into an oracle that hands
 * out presigned URLs for any object in the bucket — including another
 * organisation's documents, since signing happens with Karant's credentials and
 * not the reader's. The key is read from `workflow_artifacts` THROUGH the
 * caller's own client, so RLS decides what exists: a run the reader may not see
 * returns no rows, and no row means no link.
 *
 * 0059 made the same ruling for a runner's log and is worth reading beside this:
 * a caller may not name the object Karant reads back.
 */

export type NoteUrlResult =
  | { ok: true; url: string; filename: string }
  | { ok: false; message: string };

export async function stationNoteUrl(
  ctx: Ctx,
  runId: string,
  station: number,
): Promise<NoteUrlResult> {
  if (!Number.isInteger(station) || station < 1 || station > 11) {
    return { ok: false, message: ctx.t("chains.noteMissing") };
  }

  /*
    The note's filename is `<prefix><id>.md`. Matched with `like` rather than
    reconstructed in full, because the suffix carries the station's id and a
    reconstruction would have to know the naming rule in a second place.

    THE PREFIX COMES FROM `stationNotePrefix`, and did not until 2026-09-14.
    This built it inline as `station-${station}-`, unpadded — which matches
    NOTHING for stations 1 to 9 and matches correctly for 10 and 11. Eight of
    eleven stations answered "no note is stored" about a note that existed, and
    the two that worked were enough to make the code look right. It broke the
    download and, less visibly, the 403 re-sign that recovers an aged link.
  */
  const { data, error } = await ctx.supabase
    .from("workflow_artifacts")
    .select("filename, r2_key")
    .eq("run_id", runId)
    .like("filename", `${stationNotePrefix(station)}%`)
    .limit(1);

  if (error) return { ok: false, message: error.message };

  /*
    NO ROW IS NOT AN ERROR, and it is not "expired" either. Either the station
    has not run, or this reader cannot see the run — and RLS filters rather
    than raising, so the two are indistinguishable from here. Saying "no note
    is stored" is true of both and claims nothing about which.
  */
  const row = data?.[0];
  if (!row) return { ok: false, message: ctx.t("chains.noteMissing") };

  return {
    ok: true,
    url: downloadUrl(row.r2_key as string, row.filename as string, "text/plain"),
    filename: row.filename as string,
  };
}

/**
 * THE SAME FIX FOR THE FILES A RUN HANDS OVER — 2026-09-16.
 *
 * The conversation page minted a presigned GET for every artifact while it
 * rendered and put them in the markup. A finished run performs no further
 * action, so nothing ever re-rendered the page: fifteen minutes after arriving,
 * every Download button on it led to an expired signature. It is the defect
 * `stationNoteUrl` above was written for, in the one place that had not been
 * moved to click time.
 *
 * The caller names an ARTIFACT ID, never a key, for the reason the header
 * gives: signing happens with Karant's credentials rather than the reader's, so
 * a key taken from the caller would be an oracle over the whole bucket. The row
 * is read through the caller's own client, and the run id must match the row —
 * RLS decides what exists, and a mismatch is treated as not existing.
 */
export async function artifactUrl(
  ctx: Ctx,
  runId: string,
  artifactId: string,
): Promise<NoteUrlResult> {
  const { data, error } = await ctx.supabase
    .from("workflow_artifacts")
    .select("filename, r2_key, stage")
    .eq("id", artifactId)
    .eq("run_id", runId)
    .limit(1);

  if (error) return { ok: false, message: error.message };

  const row = data?.[0];
  if (!row) return { ok: false, message: ctx.t("thread.result.missing") };

  /* Stage 7 is the handed-over archive and is served as a zip; everything else
     a run produces is text. Page and module agree because only this decides. */
  return {
    ok: true,
    url: downloadUrl(
      row.r2_key as string,
      row.filename as string,
      row.stage === 7 ? ARCHIVE_MEDIA_TYPE : "text/plain; charset=utf-8",
    ),
    filename: row.filename as string,
  };
}
