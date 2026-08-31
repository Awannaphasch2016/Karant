import { MODELS, PROVIDERS, isClaudeModel, type Model, type ProviderId } from "./catalogue.ts";
import type { SpendAuthorization } from "../usage/authorize.ts";

/**
 * One call shape, two transports.
 *
 * PHASE-1 §4.2: *"Write against the Messages shape so the transport stays a
 * one-line change."* This is that line. Anthropic is called directly;
 * OpenRouter exposes an Anthropic-compatible `POST /api/v1/messages` that
 * models `citations:{enabled}` end to end, so the request body is identical and
 * only the URL and the auth header differ.
 *
 * No vendor SDK. Two `fetch` calls against a documented wire format add no
 * dependency, no bundled transitive tree, and nothing that can change transport
 * behaviour in a patch release — which matters more than usual here, because
 * the whole point of this file is knowing exactly who receives the bytes.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS REFUSES TO DO
 * ---------------------------------------------------------------------------
 *
 * It never posts to `/chat/completions`. On OpenRouter, sending a PDF to that
 * endpoint without naming an engine runs `mistral-ocr` on OpenRouter's OWN key
 * regardless of BYOK, billed to the OpenRouter account — one careless code path
 * sending NDA-bound scans through a vendor nobody chose. The only endpoint this
 * module knows is `/v1/messages`, and `guards.mjs` fails the build if
 * `/chat/completions` appears anywhere under `src/`.
 */

export type TextBlock = { type: "text"; text: string };
export type ImageBlock = {
  type: "image";
  source: { type: "base64"; media_type: string; data: string };
};
export type ContentBlock = TextBlock | ImageBlock;

/**
 * A content block as the Messages API RETURNS one.
 *
 * Distinct from `TextBlock`, which is what we SEND: the response carries a
 * `citations` array that a request never does, and conflating the two would
 * make the send type quietly optional-heavy for the sake of the receive type.
 *
 * Each citation points at its source by INDEX into the documents we sent, which
 * is why that array's order is load-bearing all the way to `validateCitations`.
 */
export type ResponseBlock = {
  type: string;
  text?: string;
  citations?: {
    type?: string;
    document_index?: number;
    document_title?: string | null;
    cited_text?: string;
    start_char_index?: number;
    end_char_index?: number;
  }[];
};

export type Message = { role: "user" | "assistant"; content: string | ContentBlock[] };

/**
 * Extended thinking, Claude models only. There is no "effort" parameter on
 * the real Messages API — only `thinking: {type:"enabled", budget_tokens:N}`
 * — so this is the tier name, and `THINKING_BUDGET` below is the mapping.
 *
 * Measured against claude-fable-5 on a genuinely hard prompt, 2026-08-24:
 * budget 512 spent 18 thinking_tokens, 26 output_tokens total, cost $0.00197.
 * Budget 8000 spent only 37 thinking_tokens but 554 output_tokens and cost
 * $0.02837 — about 14x. The parameter is real and moves both depth and
 * price; the visible `thinking` block's own length is not where that shows.
 */
export type Effort = "high" | "max";
const THINKING_BUDGET: Record<Effort, number> = { high: 2048, max: 10000 };

export type CallRequest = {
  /** A catalogue id, never a wire name. `resolveWireName` does that once. */
  modelId: string;
  system?: string;
  messages: Message[];
  maxTokens: number;
  temperature?: number;
  /** Ignored on a non-Claude model — see `THINKING_BUDGET` above. */
  effort?: Effort;
  signal?: AbortSignal;
  /**
   * THE RESERVATION THAT PAYS FOR THIS CALL. 0074, closing #93.
   *
   * Required, and branded, so `tsc --strict` refuses a paid call site that
   * never asked the database for budget. `SpendAuthorization` is a uuid the
   * type system will not let you write down: the only values of that type in
   * `src/` come back from `spendAuthorize()`. This is what replaces the
   * `indexOf` ordering check in `scripts/s10-factory-checks.mts` — a type
   * cannot go stale because a module moved, which is the exact defect ca5dd91
   * repaired after ten days of a red about a MOVED FILE.
   *
   * `null` is accepted and means the caller is declaring an unauthorised
   * spend. It is legal because a refusal here would be worse: the alternative
   * to a recorded ungated call is an unrecorded one. It is not free — the
   * ledger row it produces carries a null `authorization_id` and shows up in
   * the unauthorised-spend query. There is deliberately no default: a call site
   * must SAY which of the two it is.
   *
   * WHAT THIS DOES NOT DO: it is not verified here. This module holds no auth
   * context and opens no database connection — it is the transport, and giving
   * it a Supabase client would put a round trip in front of every call to
   * re-ask a question the authorising caller answered microseconds earlier.
   * The verification that matters happened in `spendAuthorize()`, under a lock,
   * before the bytes moved. Postgres is not in the path to the vendor and
   * cannot make this `fetch` fail.
   */
  authorizationId: SpendAuthorization | null;
};

export type CallResult =
  | {
      ok: true;
      text: string;
      /** Which company actually received the bytes. Recorded on the ledger. */
      provider: ProviderId;
      /** The wire name, so a ledger row can be reconciled against an invoice. */
      model: string;
      inputTokens: number;
      outputTokens: number;
      /**
       * What the VENDOR says this call cost, in USD.
       *
       * Present only where the vendor reports it. OpenRouter does, on the same
       * `/v1/messages` response, as `usage.cost`; the Anthropic API does not,
       * so this is `undefined` on that route and the caller falls back to
       * tokens x a price constant.
       *
       * The distinction matters more than it looks. A cost computed from our
       * own constant can only ever agree with itself — it drifts silently the
       * day a vendor changes a price, and there is nothing in `usage_ledger` to
       * reconcile against an invoice. S4's open box asks for exactly that
       * reconciliation, and this is what makes it possible without Azure.
       */
      vendorCostUsd?: number;
      /** The vendor's own id for this call, so a ledger line can be traced. */
      requestId?: string;
      /**
       * The response's content blocks, unflattened.
       *
       * `text` flattens them, which is all any existing caller wants — but
       * flattening discards the `citations` array attached to each block, and
       * that array is the only thing tying a sentence to the passage it came
       * from. Reconstructing that link from the prose afterwards means guessing,
       * which is precisely what native citations exist to avoid.
       */
      blocks: ResponseBlock[];
      /**
       * Whether the vendor billed this through a bring-your-own-key route.
       *
       * Worth recording because it decides WHOSE invoice the charge lands on:
       * under BYOK the money is spent on the customer's upstream account and
       * OpenRouter's own usage total does not include it.
       */
      byok?: boolean;
    }
  | { ok: false; error: string; retryable: boolean; provider: ProviderId };

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
/** OpenRouter's Anthropic-compatible endpoint. NOT `/chat/completions` — see above. */
const OPENROUTER_URL = "https://openrouter.ai/api/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

export function findModel(modelId: string): Model | null {
  return MODELS.find((m) => m.id === modelId) ?? null;
}

/**
 * Call a model, whoever serves it.
 *
 * Returns rather than throws. Every caller here is inside an ingest step that
 * has already stored something useful, and an exception would turn a partial
 * success into a failed document.
 */
export async function callModel(req: CallRequest): Promise<CallResult> {
  const model = findModel(req.modelId);
  if (!model) {
    return {
      ok: false, retryable: false, provider: "anthropic",
      error: `Unknown model id "${req.modelId}". It must appear in src/lib/ai/catalogue.ts.`,
    };
  }

  const provider = model.provider;

  if (provider !== "anthropic" && provider !== "openrouter") {
    return {
      ok: false, retryable: false, provider,
      error: `${PROVIDERS[provider].label} is not reachable through the Messages shape. Use its own client.`,
    };
  }

  const key = provider === "anthropic"
    ? process.env.ANTHROPIC_API_KEY?.trim()
    : process.env.OPENROUTER_API_KEY?.trim();

  if (!key) {
    return {
      ok: false, retryable: false, provider,
      error: `${PROVIDERS[provider].requiredEnv.join(" and ")} must be set to use ${PROVIDERS[provider].label}.`,
    };
  }

  /*
    A KEY FOR THE WRONG PROVIDER IS CAUGHT HERE, NOT BY A 401 LATER.

    Anthropic keys begin `sk-ant-`; OpenRouter keys begin `sk-or-`. Measured on
    this project: `ANTHROPIC_API_KEY` held an `sk-or-` key, which
    `api.anthropic.com` rejects with an authentication error that reads like a
    revoked key rather than a misfiled one. Naming it costs one comparison.
  */
  const expectedPrefix = provider === "anthropic" ? "sk-ant-" : "sk-or-";
  if (!key.startsWith(expectedPrefix)) {
    return {
      ok: false, retryable: false, provider,
      error:
        `The key in ${PROVIDERS[provider].requiredEnv[0]} does not look like a ${PROVIDERS[provider].label} key ` +
        `(expected it to begin "${expectedPrefix}", got "${key.slice(0, 6)}…"). ` +
        `Anthropic keys begin "sk-ant-" and OpenRouter keys begin "sk-or-".`,
    };
  }

  const budgetTokens = req.effort && isClaudeModel(model) ? THINKING_BUDGET[req.effort] : undefined;
  /*
    Anthropic requires max_tokens to exceed budget_tokens — the two share one
    ceiling, thinking spends from it first. Bumping here rather than trusting
    every caller's existing maxTokens to already leave room means a station
    asking for High/Max does not get its final answer starved to make space.
  */
  const maxTokens = budgetTokens ? Math.max(req.maxTokens, budgetTokens + 1024) : req.maxTokens;

  const body = JSON.stringify({
    model: model.apiName,
    max_tokens: maxTokens,
    ...(req.system ? { system: req.system } : {}),
    /*
      Extended thinking picks its own sampling — temperature and thinking are
      mutually exclusive on the real Messages API. Dropping temperature here
      rather than sending both is a guess this file would rather not make the
      other way: whether a vendor honours that conflict silently or errors on
      it was not measured, and finding out live in a paid station call is the
      wrong place to learn it.
    */
    ...(budgetTokens
      ? { thinking: { type: "enabled", budget_tokens: budgetTokens } }
      : req.temperature != null ? { temperature: req.temperature } : {}),
    messages: req.messages,
  });

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (provider === "anthropic") {
    headers["x-api-key"] = key;
    headers["anthropic-version"] = ANTHROPIC_VERSION;
  } else {
    headers.Authorization = `Bearer ${key}`;
    headers["anthropic-version"] = ANTHROPIC_VERSION;
    /*
      Identifies the calling application in OpenRouter's dashboard. Sent so that
      a spend line can be traced back to Karant rather than appearing as an
      anonymous BYOK call — which is the difference between reconciling an
      invoice and guessing at it.
    */
    if (process.env.NEXT_PUBLIC_APP_URL) headers["HTTP-Referer"] = process.env.NEXT_PUBLIC_APP_URL;
    headers["X-Title"] = "Karant";
  }

  let res: Response;
  try {
    res = await fetch(provider === "anthropic" ? ANTHROPIC_URL : OPENROUTER_URL, {
      method: "POST", headers, body, signal: req.signal, cache: "no-store",
    });
  } catch (err) {
    return {
      ok: false, provider, retryable: true,
      error: `Could not reach ${PROVIDERS[provider].label}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 400);
    return {
      ok: false, provider,
      // 429 and 5xx are worth another drain; 4xx is a defect in the request.
      retryable: res.status === 429 || res.status >= 500,
      error: `${PROVIDERS[provider].label} returned ${res.status}: ${detail}`,
    };
  }

  const parsed = (await res.json()) as {
    id?: string;
    content?: ResponseBlock[];
    stop_reason?: string;
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      /* OpenRouter only. Absent on the Anthropic route. */
      cost?: number;
      is_byok?: boolean;
    };
  };

  const text = (parsed.content ?? [])
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("");

  if (!text) {
    /*
      SAY WHAT CAME BACK INSTEAD. An empty answer has at least three distinct
      causes needing three different responses: `max_tokens` with only
      thinking blocks means the budget died mid-reasoning (raise maxTokens),
      a refusal is a content decision, and a bare empty array is a provider
      fault. "No text content" alone sent a real run's Verify station in
      circles on 2026-08-19 — the sentence carried nothing to act on.
    */
    const blocks = (parsed.content ?? []).map((b) => b.type).join(", ") || "none";
    return {
      ok: false, provider,
      retryable: parsed.stop_reason !== "max_tokens",
      error:
        `${PROVIDERS[provider].label} returned no text content ` +
        `(blocks: ${blocks}; stop_reason: ${parsed.stop_reason ?? "unknown"}; ` +
        `output_tokens: ${parsed.usage?.output_tokens ?? "unknown"}).`,
    };
  }

  return {
    ok: true, provider, model: model.apiName, text,
    inputTokens: parsed.usage?.input_tokens ?? 0,
    outputTokens: parsed.usage?.output_tokens ?? 0,
    /*
      Passed through only when the vendor actually reported a number. A zero is
      NOT a stand-in for "not reported": a caller that treats missing as free
      records a paid call at $0.00, which is the ledger-below-invoice failure
      arriving by a different door.
    */
    ...(typeof parsed.usage?.cost === "number" ? { vendorCostUsd: parsed.usage.cost } : {}),
    ...(typeof parsed.usage?.is_byok === "boolean" ? { byok: parsed.usage.is_byok } : {}),
    ...(parsed.id ? { requestId: parsed.id } : {}),
    /*
      Returned rather than interpreted here: what a citation MEANS is the answer
      path's business, and this module should stay a transport.
    */
    blocks: parsed.content ?? [],
  };
}
