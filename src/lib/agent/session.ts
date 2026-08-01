import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * The agent principal, app side.
 *
 * ------------------------------------------------------------------------
 * THE ROUTE, DECIDED — SPRINTS.md S1 item 5, implemented in migration 0010.
 * ------------------------------------------------------------------------
 *
 * The agent acts with the INITIATING USER'S access token and narrows its own
 * scope by setting a transaction-local `karant.claims` GUC. It does not carry a
 * token of its own, because on this project it cannot:
 *
 *   GET /v1/projects/{ref}/config/auth/signing-keys, measured 2026-07-31
 *     HS256  status "previously_used"
 *     ES256  status "in_use"
 *
 * ES256 is asymmetric and Supabase keeps the private half, so there is no
 * supported way to sign a token PostgREST will accept. The legacy HS256 secret
 * is symmetric and would work, which is exactly why it must not be used: anyone
 * holding it can mint `{"role":"service_role"}`, and service_role carries
 * BYPASSRLS — it would turn off every policy including the cage. A secret that
 * mints the banned key is worse than the banned key.
 *
 * ------------------------------------------------------------------------
 * WHY EVERY CALL TAKES A runId, AND WHY THERE IS NO `begin()` HERE
 * ------------------------------------------------------------------------
 *
 * `set_config(…, is_local => true)` lasts until the end of the TRANSACTION, and
 * PostgREST gives every HTTP request its own transaction. Calling a `begin()`
 * RPC and then querying in a second request would cage nothing — the claims
 * would be gone before the second request started. Session-level config is not
 * the fix and would be far worse: PostgREST pools connections, so it would leak
 * one caller's scope into an unrelated user's next request.
 *
 * So the cage is entered inside the same database function that does the work,
 * and this module is a list of those functions. There is no uncaged agent call
 * to forget to wrap, because there is no uncaged agent call.
 *
 * `scripts/guards.mjs` (`agent-uses-caged-rpc`) fails the build if anything in
 * this directory reaches for a table with `.from(` or calls an RPC that is not
 * on the allow-list below.
 *
 * ------------------------------------------------------------------------
 * WHAT THE CAGE DEFENDS AGAINST
 * ------------------------------------------------------------------------
 *
 * The model, not the host. A compromised worker process could simply not call
 * these functions and would then act as the signed-in user — that is a blast
 * radius problem, and the answer to it is that the process runs our code.
 *
 * What it does defend against is the thing this product is actually exposed to:
 * a prompt injection sitting in a pasted transcript or an imported ADR telling
 * the model to go and read another client's corpus. It cannot, because the only
 * tool it has already narrowed the transaction before the injected text was
 * read, and Postgres refuses before the model is consulted.
 *
 * Invariants 13–16 in `scripts/rls-test.mjs` prove it, including invariant 15,
 * which forges the best claims an attacker could pick and measures that they
 * lose access rather than gain it.
 */

/** The claims the database derived from the run row. Never client-supplied. */
export type AgentClaims = {
  org_id: string;
  client_id: string;
  project_id: string;
  run_id: string;
};

export type AgentChunk = {
  chunk_id: number;
  document_id: string;
  filename: string;
  doc_type: string;
  project_id: string;
  text: string;
  anchor_kind: string;
  anchor: unknown;
  page_index: number | null;
  citable: boolean;
  quality_flag: string | null;
  score: number;
};

export type AgentResult<T> = { ok: true; data: T } | { ok: false; message: string };

/** Postgres refuses with this when a run is not visible, or the cage denies. */
const RLS_VIOLATION = "42501";

function refused(message: string, code?: string): string {
  return code === RLS_VIOLATION
    ? "That run is not available to you."
    : message;
}

/**
 * Enter the cage and report what it narrowed to.
 *
 * ONLY useful for showing an operator the scope a run will execute under — the
 * claims do not survive the response, by design. Nothing that reads data should
 * call this and then query; it must call a caged function instead.
 */
export async function describeAgentScope(runId: string): Promise<AgentResult<AgentClaims>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("karant_agent_begin", { p_run_id: runId });

  if (error) return { ok: false, message: refused(error.message, error.code) };
  return { ok: true, data: data as unknown as AgentClaims };
}

/**
 * Retrieval, inside the cage.
 *
 * There is no project argument. The database takes the project from the run's
 * own row, so this cannot be pointed at another project even by a caller that
 * wants to.
 *
 * `querySeg` must already be segmented with `Intl.Segmenter('th')` — the SAME
 * segmenter the ingest worker used for `text_seg`. Postgres has no Thai
 * text-search configuration, so an unsegmented Thai query becomes one lexeme
 * and ts_rank returns zero with no error at all.
 */
export async function agentSearchChunks(args: {
  runId: string;
  querySeg: string;
  embedding?: number[] | null;
  limit?: number;
}): Promise<AgentResult<AgentChunk[]>> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("agent_search_chunks", {
    p_run_id: args.runId,
    p_query_seg: args.querySeg,
    // pgvector's wire format over PostgREST is the bracketed literal, not JSON.
    p_embedding: args.embedding ? `[${args.embedding.join(",")}]` : undefined,
    p_limit: args.limit ?? 8,
  });

  if (error) return { ok: false, message: refused(error.message, error.code) };
  return { ok: true, data: (data ?? []) as AgentChunk[] };
}
