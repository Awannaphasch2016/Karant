/**
 * Should the drain resume at embedding instead of extracting?
 *
 * ---------------------------------------------------------------------------
 * DECIDED FROM THE CHUNKS, NOT FROM `status`. THE FIRST VERSION USED `status`
 * AND WAS INERT.
 * ---------------------------------------------------------------------------
 *
 * `claim_next_document` ends with:
 *
 *     update documents set status = 'extracting', claimed_at = now() where id = v_id;
 *
 * The claim IS the lock, so it necessarily mutates the row before any caller
 * can read it. A drain that claims and then reads `status` therefore sees
 * `extracting` every time — never `chunked` — so a guard written as
 * `status === 'chunked'` can never fire. It read correctly, passed review, and
 * did nothing.
 *
 * The condition that actually matters was never the status anyway. It is: **does
 * this document already have chunks that lack vectors?** That is the definition
 * of "already extracted, still needs embedding", it is what `0019` taught
 * `claim_next_document` to look for when deciding to claim, and no claim can
 * overwrite it.
 *
 * ---------------------------------------------------------------------------
 * WHAT THE INERT VERSION COST
 * ---------------------------------------------------------------------------
 *
 * On a scan-only document:
 *
 *   1. claimed — it holds OCR chunks bought from a vision model
 *   2. re-extracted, because the guard could not fire. There is no text layer,
 *      so extraction returns ZERO chunks — correctly
 *   3. the zero-chunk branch calls `write_document_chunks(p_chunks => [])`
 *   4. that function opens with an unconditional
 *      `delete from chunks where document_id = ...`
 *
 * Measured: the buoy TOR lost all 22 of its transcription chunks this way, and
 * the corpus went from 83 `pdf_ocr` chunks to 61.
 *
 * ---------------------------------------------------------------------------
 * WHY NOT DEFEND INSIDE `write_document_chunks`
 * ---------------------------------------------------------------------------
 *
 * An empty extraction is LEGITIMATE for a blank template on its first pass, and
 * refusing to record that would put a red row in front of a user who did nothing
 * wrong. The bug is re-extracting a document that was already extracted.
 */
export function shouldResumeAtEmbedding(existingChunkCount: number): boolean {
  /*
    Any chunk at all. Not "chunks without embeddings" — a fully embedded
    document is not claimed in the first place, so reaching here with chunks
    present means there is work left on them, and re-extracting would delete
    them either way.
  */
  return existingChunkCount > 0;
}
