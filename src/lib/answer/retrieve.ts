import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nfc, foldThaiDigits, segmentThai } from "@/lib/ingest/normalise";
import { embedBatch } from "@/lib/embed/workers-ai";
import type { RetrievedChunk } from "./cite";

/**
 * Turn a question into evidence.
 *
 * ---------------------------------------------------------------------------
 * THE QUERY IS PREPARED THE SAME WAY THE CHUNKS WERE
 * ---------------------------------------------------------------------------
 *
 * `prepareChunkText` writes `text_seg` as `foldThaiDigits(segmentThai(nfc(t)))`.
 * The query must go through the identical pipeline, and each step fails
 * silently on its own if it does not:
 *
 *   - **segmentation.** Postgres has no Thai text-search configuration, so an
 *     unsegmented Thai sentence becomes ONE lexeme. It does not error — it
 *     returns `ts_rank = 0`, and the lexical half of the hybrid search
 *     contributes nothing while appearing to work
 *   - **digit folding.** The index holds `๕๐๐` folded to `500`. A question
 *     typed with Thai numerals would miss a passage that contains the same
 *     number, and a question typed with Arabic numerals would miss a passage
 *     that stored Thai ones
 *   - **NFC.** Done once, here, on the query only. The chunks were normalised
 *     at ingest; this is the other side of the same comparison
 *
 * None of these produce an error. They produce an answer that is merely worse,
 * which is why they are written down rather than assumed.
 *
 * ---------------------------------------------------------------------------
 * WHAT IS NOT HERE YET
 * ---------------------------------------------------------------------------
 *
 * The static bilingual glossary S5 asks for. It maps an English question term
 * onto the Thai the corpus actually uses — "penalty" onto the phrase a Thai
 * contract writes — so an English question reaches Thai text.
 *
 * It is not implemented as a constant in this file because it cannot be: a Thai
 * literal in `src/` is what `no-thai-in-ui` refuses, and correctly, since real
 * Thai belongs in the database. It needs the same treatment `doc_type_labels`
 * got in 0031. Recorded here rather than half-built, because a glossary that
 * silently covers three terms is worse than one everybody knows is absent.
 */

/**
 * What `search_chunks` actually returns, written down.
 *
 * Separate from `RetrievedChunk` on purpose: that is the shape the answer path
 * wants, this is the shape Postgres emits, and conflating them with a cast is
 * what let `id` be `undefined` in production. Changing a column name in a
 * migration now breaks a build here instead of quietly emptying a search.
 */
type SearchRow = {
  chunk_id: number | string;
  document_id: string;
  filename: string;
  doc_type: string | null;
  project_id: string;
  text: string;
  anchor_kind: string;
  anchor: unknown;
  page_index: number | null;
  citable: boolean;
  quality_flag: string | null;
  score: number;
};

export type Evidence = {
  chunks: RetrievedChunk[];
  /** What was actually sent to Postgres, for the answer to be reproducible. */
  querySeg: string;
  dense: boolean;
  /** Present when the dense leg could not run; retrieval was lexical only. */
  embedError?: string;
  /*
    SEPARATE FROM `embedError`, because they mean opposite things and used to
    share a field. An embedding failure degrades retrieval to lexical-only; a
    search failure returns nothing at all. Reporting the second as the first
    tells a caller "we searched with one leg" when nothing was searched.
  */
  searchError?: string;
};

/**
 * Exactly `prepareChunkText`'s transformation, minus the parts only a stored
 * chunk needs. Exported so a test can assert the two agree rather than trusting
 * that they were written to.
 */
export function prepareQuery(raw: string): string {
  return foldThaiDigits(segmentThai(nfc(raw)));
}

export async function retrieve(args: {
  supabase: SupabaseClient;
  projectIds: readonly string[];
  question: string;
  limit?: number;
  perDocCap?: number;
}): Promise<Evidence> {
  const { supabase, projectIds, question, limit = 8, perDocCap = 2 } = args;
  const querySeg = prepareQuery(question);

  /*
    The dense leg is optional and the lexical leg is not.

    Embedding reaches a vendor, and a vendor can be down or out of daily budget.
    `search_chunks` takes a null embedding and runs lexical-only, so a failed
    embedding degrades the answer instead of refusing it — but the caller is
    told, because "retrieval was half of what it should be" is something an
    answer's provenance has to record.
  */
  let embedding: number[] | null = null;
  let embedError: string | undefined;

  const embedded = await embedBatch([querySeg]);
  if (embedded.ok && embedded.vectors[0]) embedding = embedded.vectors[0];
  else embedError = embedded.ok ? "the embedder returned no vector" : embedded.error;

  const { data, error } = await supabase.rpc("search_chunks", {
    p_project_ids: projectIds as string[],
    p_query_seg: querySeg,
    p_embedding: embedding ? `[${embedding.join(",")}]` : undefined,
    p_limit: limit,
    p_per_doc_cap: perDocCap,
  });

  if (error) {
    return { chunks: [], querySeg, dense: Boolean(embedding), searchError: error.message };
  }

  /*
    ---------------------------------------------------------------------------
    `chunk_id`, NOT `id`. THE CAST USED TO LIE ABOUT THIS.
    ---------------------------------------------------------------------------

    `search_chunks` and `karant_search` both name the column `chunk_id` — checked
    against `pg_proc.proargnames` on 2026-08-03, not against the migration text.
    This function used to hand the rows back as `as RetrievedChunk[]`, and that
    type declares `id: string`. A cast is a promise, not a check, so `id` was
    `undefined` on every row ever retrieved and TypeScript had no way to know.

    Two things were silently broken by it, and neither reported anything:

      - the build plan de-duplicated four probes by `String(c.id)`, so all of
        them collapsed onto the key `"undefined"` and the model was handed ONE
        passage out of a 3,190-chunk project. Measured: "read 1 passage(s)"
      - `cite.ts` rejects a citation whose chunk was not among the retrieved
        evidence by testing `retrievedIds.has(chunk.id)`. With every id
        `undefined`, the set was `{undefined}` and the test was always true —
        a check that could not fail, which CLAUDE.md names as worse than no
        check at all

    So the mapping is explicit, the DB shape is written down as its own type, and
    a row arriving without `chunk_id` is reported rather than mapped to
    `"undefined"` all over again.
  */
  const rows = (data ?? []) as SearchRow[];
  const missing = rows.filter((r) => r.chunk_id === null || r.chunk_id === undefined).length;
  if (missing > 0) {
    return {
      chunks: [],
      querySeg,
      dense: Boolean(embedding),
      searchError:
        `retrieval returned ${missing} row(s) without chunk_id — the search function's ` +
        `output columns no longer match what this file reads`,
    };
  }

  return {
    chunks: rows.map((r) => ({
      id: String(r.chunk_id),
      document_id: r.document_id,
      filename: r.filename,
      text: r.text,
      citable: r.citable,
      anchor_kind: r.anchor_kind,
      page_index: r.page_index,
    })),
    querySeg,
    dense: Boolean(embedding),
    ...(embedError ? { embedError } : {}),
  };
}
