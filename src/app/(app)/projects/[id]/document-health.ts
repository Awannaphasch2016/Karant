import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * How healthy one project's documents are — read ONCE per request and shared by
 * the workspace header, the Overview tab and the Documents tab.
 *
 * WHY ONE LOADER. The Overview says "38 of 40 ready, 2 need attention" and the
 * Documents tab lists the two. Computed in two places, the numbers could
 * disagree, and a summary that disagrees with the list under it teaches the
 * reader to trust neither.
 *
 * WHY PROJECT-WIDE. The Documents tab used to count failed and no-text documents
 * over the thirty rows on the current page, so page one could say "nothing
 * failed" about a project whose failure sat on page three. Problems are now read
 * across the whole project, bounded and said to be bounded.
 *
 * Reads only, as the signed-in user; RLS decides what is counted.
 */

type Client = SupabaseClient<Database>;

/** `check_coverage`'s row (0002). */
export type Coverage = {
  ready: boolean;
  reason: string;
  missingFiles: string[];
  docsTotal: number;
  docsEmbedded: number;
  criticalTotal: number;
  criticalEmbedded: number;
};

export type ProblemDocument = {
  id: string;
  filename: string;
  status: string;
  lastError: string | null;
  hasTextLayer: boolean | null;
};

export type DocumentHealth = {
  coverage: Coverage | null;
  /** Documents in the project, duplicates included — what the table pages over. */
  totalDocuments: number;
  chunks: Map<string, number>;
  citable: Map<string, number>;
  totalChunks: number;
  /** The first FAILED_SHOWN failed documents, oldest first; `failedTotal` is the real count. */
  failed: ProblemDocument[];
  failedTotal: number;
  /** Indexed, but no passage came out — invisible to search. */
  noText: ProblemDocument[];
  /** Still on the way through extraction and indexing — work the drain can still pick up. */
  processing: number;
  needsAttention: number;
  /** True when the no-text scan hit its row bound, so `noText` may be incomplete. */
  noTextBounded: boolean;
  /**
   * Reads that FAILED, as their messages. Non-empty means some figure above is
   * not a measurement: a failed coverage read is not "no documents", and a
   * failed chunk count is not "every document produced no text".
   */
  errors: string[];
};

/*
  Statuses a document passes THROUGH. `chunked` is deliberately absent: a
  document that extracted to ZERO passages rests at `chunked` for good (the drain
  writes it that way, and claim_next_document skips it — 0019). Counting it here
  said "1 still processing" forever and offered a Process button that drained
  nothing. A `chunked` document WITH passages is still waiting for embedding and
  is added back below.
*/
export const PROCESSING_STATUSES = ["pending", "extracting", "extracted", "captioning"] as const;

export const FAILED_SHOWN = 20;

/*
  PostgREST caps a response at 1,000 rows. The no-text check compares indexed
  documents against the chunk counts, both of which are row fetches, so past that
  size it can under-report. It used to look at thirty rows; a thousand is a
  bound, and `noTextBounded` lets the page say so rather than imply it looked at
  everything.
*/
export const INDEXED_SCAN = 1000;

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" ? v : Number(v) || 0);

function toProblem(r: Record<string, unknown>): ProblemDocument {
  return {
    id: str(r.id),
    filename: str(r.filename),
    status: str(r.status),
    lastError: typeof r.last_error === "string" ? r.last_error : null,
    hasTextLayer: typeof r.has_text_layer === "boolean" ? r.has_text_layer : null,
  };
}

export async function loadDocumentHealth(
  supabase: Client,
  projectId: string,
): Promise<DocumentHealth> {
  const PROBLEM_COLUMNS = "id, filename, status, last_error, has_text_layer";

  const [cov, counts, total, failed, processing, indexed] = await Promise.all([
    supabase.rpc("check_coverage", { p_project_id: projectId }),
    supabase.rpc("document_chunk_counts", { p_project_id: projectId }),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("project_id", projectId),
    supabase
      .from("documents")
      .select(PROBLEM_COLUMNS, { count: "exact" })
      .eq("project_id", projectId)
      .eq("status", "failed")
      .order("created_at", { ascending: true })
      .limit(FAILED_SHOWN),
    supabase
      .from("documents")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId)
      .in("status", [...PROCESSING_STATUSES]),
    supabase
      .from("documents")
      .select(PROBLEM_COLUMNS)
      .eq("project_id", projectId)
      .in("status", ["chunked", "embedded"])
      .order("created_at", { ascending: true })
      .limit(INDEXED_SCAN),
  ]);

  /*
    EVERY READ IS CHECKED. An unchecked read turned into a confident false
    statement on the project's default view — a timed-out chunk count listed
    every searchable document as "no text came out", each with a Delete button.
  */
  const errors = [cov, counts, total, failed, processing, indexed]
    .map((r) => r.error?.message)
    .filter((m): m is string => Boolean(m));

  /* Mapped column by column — a cast is a promise, not a check. */
  const covRow = ((cov.data ?? []) as unknown as Record<string, unknown>[])[0];
  const coverage: Coverage | null = covRow
    ? {
        ready: covRow.ready === true,
        reason: str(covRow.reason),
        missingFiles: Array.isArray(covRow.missing_files) ? covRow.missing_files.map(str) : [],
        docsTotal: num(covRow.docs_total),
        docsEmbedded: num(covRow.docs_embedded),
        criticalTotal: num(covRow.critical_total),
        criticalEmbedded: num(covRow.critical_embedded),
      }
    : null;

  const chunks = new Map<string, number>();
  const citable = new Map<string, number>();
  for (const c of (counts.data ?? []) as unknown as Record<string, unknown>[]) {
    chunks.set(str(c.document_id), num(c.chunks));
    citable.set(str(c.document_id), num(c.citable_chunks));
  }
  const totalChunks = [...chunks.values()].reduce((a, b) => a + b, 0);

  const failedRows = ((failed.data ?? []) as unknown as Record<string, unknown>[]).map(toProblem);
  const failedTotal = failed.count ?? failedRows.length;
  const indexedRows = ((indexed.data ?? []) as unknown as Record<string, unknown>[]).map(toProblem);
  /* Only when the counts were READ: no count is not zero passages. */
  const noText = counts.error || indexed.error
    ? []
    : indexedRows.filter((d) => (chunks.get(d.id) ?? 0) === 0);
  const awaitingEmbedding = indexedRows.filter((d) => d.status === "chunked" && (chunks.get(d.id) ?? 0) > 0).length;

  return {
    coverage,
    totalDocuments: total.count ?? 0,
    chunks,
    citable,
    totalChunks,
    failed: failedRows,
    failedTotal,
    noText,
    noTextBounded: indexedRows.length >= INDEXED_SCAN,
    processing: (processing.count ?? 0) + awaitingEmbedding,
    needsAttention: failedTotal + noText.length,
    errors,
  };
}
