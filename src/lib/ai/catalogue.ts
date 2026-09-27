/**
 * The AI catalogue — the single source of truth for which components call a
 * model, which models they may be pointed at, and which are ready to use.
 *
 * WHY THIS IS A TYPESCRIPT MODULE AND NOT A DATABASE TABLE
 *
 * The same reasoning that keeps `decision_points` out of Postgres applies here:
 * this is a compile-time constant, not tenant data. Putting it in a table would
 * make every resolution a network round trip, and — worse — it would make the
 * catalogue globally writable with no org_id, so one bad UPDATE would repoint
 * every tenant's inference at once.
 *
 * What IS tenant data is the *choice*: which model a given org selected for a
 * given component. That lives in `ai_settings` (migration 0006), one row per
 * (org, component), admin-writable and RLS-protected.
 *
 * So: catalogue here, choices in the database, and nothing anywhere else. There
 * is no third place a model id may appear — if you find a model string outside
 * this file, it is a bug.
 */

// ---------------------------------------------------------------------------
// Readiness
// ---------------------------------------------------------------------------

/**
 * A component or file type is only `ready` when the team has decided it is.
 * `not_ready` is a first-class state, not an absence: the code path is built
 * and reachable, it simply refuses and says so.
 *
 * This exists because "we'll wire it up later" otherwise becomes either a
 * silent no-op or a surprise invoice. Neither is acceptable on a product whose
 * whole claim is that it tells you what it does not know.
 */
export type Readiness = "ready" | "not_ready";

export const NOT_READY_NOTE =
  "This feature is not ready yet. It is implemented but disabled pending a decision.";

// ---------------------------------------------------------------------------
// Providers and models
// ---------------------------------------------------------------------------

export type ProviderId = "anthropic" | "azure" | "bedrock" | "cloudflare" | "openrouter";

export interface Provider {
  id: ProviderId;
  label: string;
  /** Shown in the admin UI so an operator knows who processes their data. */
  processorNote: string;
  /** Env vars that must be present for this provider to work at all. */
  requiredEnv: readonly string[];
  /**
   * True when selecting this provider adds a SUB-PROCESSOR the customer has
   * not already contracted with — which makes it a disclosure question, not a
   * configuration one.
   *
   * The database enforces this independently in
   * `provider_needs_acknowledgement()`. Two copies, deliberately: a safety gate
   * that lives only in the code being gated is not a gate. See 0023.
   */
  needsAcknowledgement?: boolean;
}

export const PROVIDERS: Readonly<Record<ProviderId, Provider>> = {
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    processorNote: "Called directly. Data processor under Anthropic's commercial terms.",
    requiredEnv: ["ANTHROPIC_API_KEY"],
  },
  azure: {
    id: "azure",
    label: "Azure Document Intelligence",
    processorNote:
      "Microsoft acts as data processor. The only vendor documenting Thai for both printed and handwritten text.",
    requiredEnv: ["AZURE_DOCINTEL_ENDPOINT", "AZURE_DOCINTEL_KEY"],
  },
  bedrock: {
    id: "bedrock",
    label: "Amazon Bedrock",
    processorNote:
      "AWS acts as data processor in the account's own region. Anthropic does NOT receive the bytes on this route — the model runs inside AWS — so it is one processor, not two, which is the opposite of the OpenRouter route. Requests are SigV4-signed per request; no long-lived bearer token is sent.",
    requiredEnv: ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION"],
  },
  cloudflare: {
    id: "cloudflare",
    label: "Cloudflare Workers AI",
    processorNote: "Called over HTTPS. Free tier covers this workload.",
    requiredEnv: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"],
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter (BYOK)",
    processorNote:
      "OpenRouter receives the document text and routes it to the model provider. That is TWO processors for one call — OpenRouter, plus whichever provider serves the model — and the second one changes with the model chosen. Under BYOK the model provider bills your own account, which changes the invoice and not who reads the bytes.",
    requiredEnv: ["OPENROUTER_API_KEY"],
    needsAcknowledgement: true,
  },
} as const;

/** What a model can be asked to do. A component only accepts matching models. */
export type Capability = "text" | "vision" | "ocr" | "embedding";

export interface Model {
  id: string;
  provider: ProviderId;
  label: string;
  /** The identifier actually sent on the wire. Never construct this by hand. */
  apiName: string;
  capabilities: readonly Capability[];
  /** Free-text guidance shown in the admin picker. Keep it factual. */
  note: string;
  readiness: Readiness;
  /**
   * Whether this model returns text WITH coordinates.
   *
   * The single fact the citation contract turns on, and the reason step 7 can
   * be served by two kinds of model that do not make the same promise. Text
   * without coordinates cannot be highlighted on a page and cannot be proved
   * verbatim, so chunks produced from it are stored `citable = false`.
   *
   * Absent means false. Only a document-intelligence service returns spans and
   * polygons; a language model reading an image returns prose, however fluent.
   */
  returnsCoordinates?: boolean;
  /**
   * List price in USD per MILLION tokens, as published by the provider.
   *
   * Used for the SPEND GATE's before-the-call estimate, never for the ledger —
   * `usage.cost` from the vendor is what gets recorded. The distinction matters
   * because the runners used to carry a single hard-coded Haiku price constant:
   * apply that to Qwen3-VL, which is ten times cheaper, and every page is
   * estimated at 10x its real cost, so the gate refuses work a project could
   * easily afford. An estimate that is wrong in the expensive direction looks
   * conservative and quietly stops the pipeline.
   */
  pricing?: { inPerMTok: number; outPerMTok: number };
  /**
   * Why THIS model is held, when `readiness` is "not_ready".
   *
   * The component's `holdReason` used to answer for everything on hold. That
   * was fine while a component was held as a whole, and wrong the moment a
   * READY component was allowed to offer a HELD model: picking Gemini for a
   * working step reported the reason Azure was unconfigured.
   */
  holdReason?: string;
}

export const MODELS: readonly Model[] = [
  // --- Anthropic ---------------------------------------------------------
  {
    id: "claude-sonnet-5",
    provider: "anthropic",
    pricing: { inPerMTok: 2.0, outPerMTok: 10.0 },
    label: "Claude Sonnet 5",
    apiName: "claude-sonnet-5",
    capabilities: ["text", "vision"],
    note: "Default for answers. Native document citations returning char_location and page_location.",
    readiness: "not_ready",
    /*
      NO ANTHROPIC API KEY IS CONFIGURED, so this route cannot be called.

      Held 2026-08-03 at the user's request, for the same reason the non-Claude
      OpenRouter models are held: a picker that offers a model which fails at
      call time is a trap. The failure would arrive per document, after the
      setting looked applied.

      This is TRIVIALLY REVERSIBLE and deliberately so — it is a missing
      credential, not a judgement about the model. `docs/adr/0000-anthropic-
      direct-key.md` is the open question for the business; the day a key exists,
      delete this hold and these three become the best answer route available,
      because native citations return character offsets that the OpenRouter
      shim strips.
    */
    holdReason:
      "No ANTHROPIC_API_KEY is configured, so the direct Anthropic route cannot be called. " +
      "Use the OpenRouter equivalent; an administrator can enable the direct route by adding the key.",
  },
  {
    id: "claude-opus-5",
    provider: "anthropic",
    pricing: { inPerMTok: 5.0, outPerMTok: 25.0 },
    label: "Claude Opus 5",
    apiName: "claude-opus-5",
    capabilities: ["text", "vision"],
    note: "Escalate here only if the eval harness shows a citation-quality gap. Costs more per token.",
    readiness: "not_ready",
    /*
      NO ANTHROPIC API KEY IS CONFIGURED, so this route cannot be called.

      Held 2026-08-03 at the user's request, for the same reason the non-Claude
      OpenRouter models are held: a picker that offers a model which fails at
      call time is a trap. The failure would arrive per document, after the
      setting looked applied.

      This is TRIVIALLY REVERSIBLE and deliberately so — it is a missing
      credential, not a judgement about the model. `docs/adr/0000-anthropic-
      direct-key.md` is the open question for the business; the day a key exists,
      delete this hold and these three become the best answer route available,
      because native citations return character offsets that the OpenRouter
      shim strips.
    */
    holdReason:
      "No ANTHROPIC_API_KEY is configured, so the direct Anthropic route cannot be called. " +
      "Use the OpenRouter equivalent; an administrator can enable the direct route by adding the key.",
  },
  {
    id: "claude-haiku-4-5",
    provider: "anthropic",
    pricing: { inPerMTok: 1.0, outPerMTok: 5.0 },
    label: "Claude Haiku 4.5",
    apiName: "claude-haiku-4-5",
    capabilities: ["text", "vision"],
    note: "Default for captioning and structured extraction. Images bill at roughly (w x h) / 750 tokens — downsample first.",
    readiness: "not_ready",
    /*
      NO ANTHROPIC API KEY IS CONFIGURED, so this route cannot be called.

      Held 2026-08-03 at the user's request, for the same reason the non-Claude
      OpenRouter models are held: a picker that offers a model which fails at
      call time is a trap. The failure would arrive per document, after the
      setting looked applied.

      This is TRIVIALLY REVERSIBLE and deliberately so — it is a missing
      credential, not a judgement about the model. `docs/adr/0000-anthropic-
      direct-key.md` is the open question for the business; the day a key exists,
      delete this hold and these three become the best answer route available,
      because native citations return character offsets that the OpenRouter
      shim strips.
    */
    holdReason:
      "No ANTHROPIC_API_KEY is configured, so the direct Anthropic route cannot be called. " +
      "Use the OpenRouter equivalent; an administrator can enable the direct route by adding the key.",
  },

  // --- OpenRouter --------------------------------------------------------
  /*
    TWO DIFFERENT DECISIONS WEAR THE SAME LABEL HERE, AND CONFLATING THEM IS THE
    MISTAKE THIS COMMENT EXISTS TO PREVENT.

    Routing Claude THROUGH OpenRouter changes the transport and nothing else:
    identical weights, identical output, identical Thai quality. What you take
    on is routing risk — a silent fallback to shared capacity when your key
    rate-limits, and no way to pin a jurisdiction because BYOK endpoints are
    prioritised regardless of `provider.order`.

    Routing to GEMINI through OpenRouter changes the model. That is where the
    ~$7/month saving actually comes from, and it is also where the Thai quality
    is unmeasured and where Google's unpaid-tier terms permit human review of
    API input. The saving and the risk are the same choice; they are not
    available separately.

    So the first is `ready` and the second is `not_ready` until the Thai
    comparison in §13 has been run. Both still require an acknowledgement,
    because both put OpenRouter itself in the path.
  */
  {
    id: "openrouter-claude-haiku-4-5",
    provider: "openrouter",
    pricing: { inPerMTok: 1.0, outPerMTok: 5.0 },
    label: "Claude Haiku 4.5 · via OpenRouter",
    apiName: "anthropic/claude-haiku-4-5",
    capabilities: ["text", "vision"],
    /*
      MEASURED 2026-08-03: NATIVE CITATIONS DO NOT SURVIVE THIS TRANSPORT.

      A `document` block with `citations: { enabled: true }` is forwarded — the
      model demonstrably reads it and answers from it — but the response carries
      NO `citations` array. Probed in isolation from retrieval: one short
      document, one question it plainly answers, the model replying "According to
      Clause 7.3…" and returning 0 citations.

      That is not a fidelity problem, it is an absence. The answers path cannot
      rely on native citations on this route; it needs either the Anthropic
      direct route or a quote-containment fallback.
    */
    note: "Identical model to the direct Anthropic route — same weights, same output. What changes is that OpenRouter sits in the path. NATIVE CITATIONS ARE NOT RETURNED through it (measured 2026-08-03), so the answers path needs the direct route or a quote-matching fallback. No cost saving under BYOK; this exists for operators who already centralise billing there.",
    readiness: "ready",
  },
  {
    id: "openrouter-claude-sonnet-5",
    provider: "openrouter",
    pricing: { inPerMTok: 2.0, outPerMTok: 10.0 },
    label: "Claude Sonnet 5 · via OpenRouter",
    apiName: "anthropic/claude-sonnet-5",
    capabilities: ["text", "vision"],
    /*
      FLIPPED TO READY 2026-08-02, AND THE WARNING DID NOT DISAPPEAR — IT MOVED.

      This was `not_ready` for one reason: char_location citation fidelity
      through a proxy is unproven on Thai, and an off-by-N in offset marshalling
      returns a schema-valid response with silently wrong highlights.

      That is an ANSWERS-PATH concern. It says nothing about transcribing a
      scanned page, which produces no offsets to marshal — so a global
      not_ready was holding this model out of a step it is perfectly able to
      serve, which is why it could not be offered on OCR Reader.

      The warning now lives on `answer.heldModels`, where it binds exactly the
      pairing it was ever about. Deleting it here without putting it there
      would have been the silent loss this comment exists to prevent.
    */
    note: "Identical model to the direct Anthropic route — same weights, same output. Held on the answers path only, where citation-offset fidelity through a proxy is unproven on Thai; that concern does not reach transcription.",
    readiness: "ready",
  },
  {
    id: "openrouter-claude-opus-5",
    provider: "openrouter",
    pricing: { inPerMTok: 5.0, outPerMTok: 25.0 },
    label: "Claude Opus 5 · via OpenRouter",
    apiName: "anthropic/claude-opus-5",
    capabilities: ["text", "vision"],
    note: "Identical model to the direct Anthropic route. Costs more per token than Haiku or Sonnet — worth it only where the eval harness shows a quality gap, not by default.",
    readiness: "ready",
  },
  {
    id: "openrouter-claude-fable-5",
    provider: "openrouter",
    /*
      MEASURED, NOT DERIVED FROM ONE SMALL CALL. A 15-token probe priced this
      at $10/$50 per Mtok by simple arithmetic, and that number could have been
      a minimum-billing artifact on a tiny sample — the same trap as estimating
      cost from file size. Cross-checked against OpenRouter's own
      `/api/v1/models` listing, 2026-08-25: `prompt: "0.00001"`,
      `completion: "0.00005"` per token, i.e. the same $10/$50 the probe
      implied. Both agree, so this is real rather than rounding.

      IT IS THE MOST EXPENSIVE MODEL IN THE FAMILY VIA THIS ROUTE — 2x Opus
      5's rate, not a smaller sibling the name might suggest.
    */
    pricing: { inPerMTok: 10.0, outPerMTok: 50.0 },
    label: "Claude Fable 5 · via OpenRouter",
    apiName: "anthropic/claude-fable-5",
    capabilities: ["text", "vision"],
    note: "Identical model to the direct Anthropic route. The MOST expensive of the four Claude models offered here — $10/$50 per Mtok, twice Opus 5's rate. 1M token context via this route. Confirmed reachable with a real call, 2026-08-25 — HTTP 200, correct reply, real usage/cost returned.",
    readiness: "ready",
  },
  {
    id: "bedrock-claude-sonnet-4-6",
    provider: "bedrock",
    pricing: { inPerMTok: 3, outPerMTok: 15 },
    label: "Claude Sonnet 4.6 · via Amazon Bedrock",
    apiName: "global.anthropic.claude-sonnet-4-6",
    capabilities: ["text"],
    note: "PROBED LIVE 2026-09-18 from ap-southeast-1, clean text, 1310ms. Access is per-account and is NOT what ListFoundationModels reports: the region lists Sonnet 5, Opus 5 and Fable 5, and all three return 403 \"not available for this account\" on invoke. Only models whose invoke returned 200 appear here. PRICING IS THE PUBLISHED ANTHROPIC LIST RATE and has NOT been reconciled against an AWS invoice — treat the spend-gate estimate as unverified on this route until it has. Bedrock's response carries no usage.cost, so the ledger records tokens, not vendor cost.",
    readiness: "ready",
  },
  {
    id: "bedrock-claude-haiku-4-5",
    provider: "bedrock",
    pricing: { inPerMTok: 1, outPerMTok: 5 },
    label: "Claude Haiku 4.5 · via Amazon Bedrock",
    apiName: "global.anthropic.claude-haiku-4-5-20251001-v1:0",
    capabilities: ["text"],
    note: "PROBED LIVE 2026-09-18 from ap-southeast-1, clean text, 954ms — the cheapest working route. Access is per-account and is NOT what ListFoundationModels reports: the region lists Sonnet 5, Opus 5 and Fable 5, and all three return 403 \"not available for this account\" on invoke. Only models whose invoke returned 200 appear here. PRICING IS THE PUBLISHED ANTHROPIC LIST RATE and has NOT been reconciled against an AWS invoice — treat the spend-gate estimate as unverified on this route until it has. Bedrock's response carries no usage.cost, so the ledger records tokens, not vendor cost.",
    readiness: "ready",
  },
  {
    id: "bedrock-claude-opus-4-6",
    provider: "bedrock",
    pricing: { inPerMTok: 15, outPerMTok: 75 },
    label: "Claude Opus 4.6 · via Amazon Bedrock",
    apiName: "global.anthropic.claude-opus-4-6-v1",
    capabilities: ["text"],
    note: "PROBED LIVE 2026-09-18 from ap-southeast-1, clean text, 1698ms. Access is per-account and is NOT what ListFoundationModels reports: the region lists Sonnet 5, Opus 5 and Fable 5, and all three return 403 \"not available for this account\" on invoke. Only models whose invoke returned 200 appear here. PRICING IS THE PUBLISHED ANTHROPIC LIST RATE and has NOT been reconciled against an AWS invoice — treat the spend-gate estimate as unverified on this route until it has. Bedrock's response carries no usage.cost, so the ledger records tokens, not vendor cost.",
    readiness: "ready",
  },
  {
    id: "bedrock-claude-sonnet-4-5",
    provider: "bedrock",
    pricing: { inPerMTok: 3, outPerMTok: 15 },
    label: "Claude Sonnet 4.5 · via Amazon Bedrock",
    apiName: "global.anthropic.claude-sonnet-4-5-20250929-v1:0",
    capabilities: ["text"],
    note: "PROBED LIVE 2026-09-18 from ap-southeast-1, clean text, 2099ms. Access is per-account and is NOT what ListFoundationModels reports: the region lists Sonnet 5, Opus 5 and Fable 5, and all three return 403 \"not available for this account\" on invoke. Only models whose invoke returned 200 appear here. PRICING IS THE PUBLISHED ANTHROPIC LIST RATE and has NOT been reconciled against an AWS invoice — treat the spend-gate estimate as unverified on this route until it has. Bedrock's response carries no usage.cost, so the ledger records tokens, not vendor cost.",
    readiness: "ready",
  },
  {
    /*
      A FREE MODEL, ADDED SO THE LINE CAN BE WALKED AT ZERO SPEND.

      Added 2026-09-17: the paid routes were exhausted (OpenRouter credits
      depleted mid-run during EXP-001, weekly premium quota spent), which
      stopped the product owner walking a REAL run to finish the factory UI.
      The virtual provider gives recorded content; this gives real generation
      at $0 — a different thing, and the one the UI work needs.

      PROBED, NOT ASSUMED, through https://openrouter.ai/api/v1/messages —
      the Anthropic-shaped endpoint this client actually posts to — on
      2026-09-17: returned clean text in 2.5s. Three sibling free models were
      probed in the same pass and are NOT listed: two answered 200 with NO
      TEXT AT ALL (the silent failure this file has caught before), and
      nemotron-3.5-lightning leaked its reasoning preamble ("Here's a thinking
      process:") into the body, which would land verbatim in a station note.
      A fourth, nemotron-3-ultra-550b, answered cleanly but took 33s — eleven
      stations of that is six minutes of waiting, so it is omitted for the
      UI-iteration purpose this row exists to serve rather than for quality.

      WHAT IT IS NOT: a quality certificate. Nothing here says this model
      drafts as well as Sonnet, and EXP-004 is the standing reminder that a
      cheap substitution must earn its invariant rather than inherit it. It is
      listed so the LINE can be exercised for free; the default stays Sonnet.
    */
    id: "openrouter-nex-n2-5-pro-free",
    provider: "openrouter",
    pricing: { inPerMTok: 0, outPerMTok: 0 },
    label: "Nex N2.5 Pro (free) · via OpenRouter",
    apiName: "nex-agi/nex-n2.5-pro:free",
    capabilities: ["text"],
    note: "FREE tier. Probed 2026-09-17 through the Anthropic-shaped endpoint: clean text, 2.5s. For walking the line at zero spend — draft quality is UNMEASURED against Sonnet, and free-tier traffic is commonly licensed for training, so never point client or corpus work at it.",
    readiness: "ready",
  },
  {
    id: "openrouter-gemini-2-5-flash-lite",
    provider: "openrouter",
    label: "Gemini 2.5 Flash Lite · via OpenRouter",
    apiName: "google/gemini-2.5-flash-lite",
    capabilities: ["text", "vision"],
    note: "A DIFFERENT model, ~$0.86/project cheaper. Held until the Thai screenshot comparison runs — and note Google's unpaid-tier terms permit human review of API input, which a router failover can reach without returning an error.",
    readiness: "not_ready",
    holdReason:
      "Gemini 2.5 Flash Lite is a DIFFERENT model, not a different route to the same one, and its Thai quality here is unmeasured — the §13 comparison has not been run. Google's unpaid-tier terms also permit human review of API input, which a router failover can reach without returning an error. The ~$0.86/project saving and that exposure are the same choice; they are not available separately.",
  },


  /*
    --- OPEN-WEIGHT VISION MODELS, FOR READING SCANNED PAGES -----------------

    Added 2026-08-02 at the product owner's request, so step 7 can be pointed at
    something other than Claude without touching code.

    Every entry below was PROBED through `https://openrouter.ai/api/v1/messages`
    — the Anthropic-shaped endpoint this client actually posts to — with a real
    base64 image block, because routing a non-Anthropic model through an
    Anthropic-shaped shim is not something to assume. Two of them answer 200 and
    return no text at all; they are held for that measured reason rather than
    listed as though they worked.

    None of them returns coordinates. That is not a gap to close by picking a
    better one: only a document-intelligence service returns spans and polygons,
    so output from any of these is stored `citable = false`. They compete with
    Claude on COST and on transcription quality, never on quotability.
  */
  {
    id: "openrouter-qwen3-vl-32b",
    provider: "openrouter",
    pricing: { inPerMTok: 0.1, outPerMTok: 0.42 },
    label: "Qwen3-VL 32B Instruct · via OpenRouter",
    apiName: "qwen/qwen3-vl-32b-instruct",
    capabilities: ["text", "vision"],
    note:
      "MEASURED UNSTABLE. Cheapest option that transcribes Thai at all, and on its good pages it beats Haiku — but it collapsed on 1 of 3 clean pages scored against ground truth. MEASURED on 6 dense Thai pages, against Haiku 4.5 bought on the SAME pages in the same run: 12,043 characters at 86.9% Thai script versus Haiku's 11,448 at 89.2%, for $0.0037 against Haiku's $0.0572 — 15.5x cheaper. Agreement with Haiku is 0.688, but see the readiness note: Haiku agrees with its own earlier run at only 0.711, so that figure measures transcription variance rather than a quality gap.",
    readiness: "not_ready",
    /*
      HELD AFTER A SECOND MEASUREMENT, having been cleared on the first.

      Against the embedded text layer as ground truth it beat Haiku on two of
      three clean pages — and collapsed on the third, at 83.5% CER and 23.1%
      character overlap where Haiku scored 25.5% and 93.2% on the same rendered
      image. That is not a worse transcription, it is a different document. A second run over a different clean page did it again — 87.0% CER, 15.8% overlap — so it is two catastrophic pages in seven, not one unlucky render.

      One catastrophic page in three is disqualifying for a route whose output
      is written into the index: the failure is silent, produces fluent text,
      and nothing downstream can tell it apart from a good page.
    */
  },
  {
    id: "openrouter-qwen3-vl-8b",
    provider: "openrouter",
    pricing: { inPerMTok: 0.12, outPerMTok: 0.45 },
    label: "Qwen3-VL 8B Instruct · via OpenRouter",
    apiName: "qwen/qwen3-vl-8b-instruct",
    capabilities: ["text", "vision"],
    note:
      "MEASURED UNSTABLE on Thai. One 6-page run produced 11,557 characters at 89.4% Thai script with 5 [illegible] markers; a second run over the SAME six pages produced 28,513 characters at 72.0% Thai with 1,433 [illegible] markers — two and a half times the text anything else produced, which is a model looping rather than transcribing.",
    readiness: "not_ready",
    /*
      THIS WAS MARKED READY AND IS BEING WALKED BACK.

      It was promoted on a single 6-page sample that looked good. The very next
      run over the same pages degenerated. One sample is not a measurement, and
      the failure mode matters here more than the average: a model that loops
      produces a large, fluent-looking transcription that is mostly noise, which
      is exactly the output this product must never index as though it were the
      document.
    */
    holdReason:
      "Degenerated on a repeat run over the same six Thai pages: 28,513 characters at 72% Thai script with 1,433 [illegible] markers, against 11,557 characters and 5 markers on the first pass. The 32B variant is stable across both runs, costs the same, and should be used instead.",
  },
  {
    id: "openrouter-qwen3-vl-30b-a3b",
    provider: "openrouter",
    pricing: { inPerMTok: 0.13, outPerMTok: 0.52 },
    label: "Qwen3-VL 30B A3B Instruct · via OpenRouter",
    apiName: "qwen/qwen3-vl-30b-a3b-instruct",
    capabilities: ["text", "vision"],
    note: "Mixture-of-experts variant: 30B total, ~3B active per token, so it prices near the 8B while carrying more capacity.",
    readiness: "not_ready",
    holdReason: "Held until the Thai comparison in S0 has run. No page in this corpus has been scored against it.",
  },
  {
    id: "openrouter-qwen3-vl-235b",
    provider: "openrouter",
    pricing: { inPerMTok: 0.21, outPerMTok: 1.9 },
    label: "Qwen3-VL 235B A22B Instruct · via OpenRouter",
    apiName: "qwen/qwen3-vl-235b-a22b-instruct",
    capabilities: ["text", "vision"],
    note:
      "The best of the Qwen family and the most accurate model tried on UNDEGRADED pages — 22.0% CER / 86.8% overlap on clean pages against Haiku 4.5's 24.3% / 87.8%, and 17.3% / 92.4% on glyph-corrupt pages against Haiku's 27.3% / 89.3%, at a fifth the cost. It stays the strongest choice for text-layer pages, and it is measurably better than Haiku on damaged fonts.",
    /*
      HELD AFTER THE DEGRADED-SCAN RUN, having been cleared on undegraded pages.

      Promoted here earlier today on the strength of producing no outlier in 14
      measured pages. Then the same four clean pages were degraded to scan-like
      conditions — greyscale, 0.4deg skew, 45% resolution, blur, JPEG q38 — and it
      collapsed on one: 49.2% CER and 53.6% character overlap, against 22.5% and
      81.4% on the identical page undegraded, while Haiku 4.5 held at 15.0% and
      90.6% on that same degraded image.

      This is the SAME RULE its 8B and 32B siblings were held under, applied to
      the same evidence. What makes it decisive rather than unlucky is the
      population: degraded pages ARE the paid OCR route. A model that loses half
      a page there fails on exactly the input it would be selected to read, and
      it fails silently — fluent text, nothing downstream able to tell.

      Undegraded, it remains the most accurate model measured. If step 7 is ever
      pointed at text-layer pages rather than scans, this hold should be revisited
      on that evidence rather than carried over.
    */
    readiness: "not_ready",
    holdReason:
      "Collapsed under scan-like degradation: 53.6% character overlap on a page where it scored 81.4% undegraded and where Claude Haiku 4.5 scored 90.6% on the identical degraded image. Degraded pages are precisely what the OCR route reads, so this is a failure on the target population, not a lab curiosity. It beats Haiku on undegraded and on glyph-corrupt pages, and is worth revisiting if the route ever serves those.",
  },
  {
    id: "openrouter-qwen2-5-vl-72b",
    provider: "openrouter",
    pricing: { inPerMTok: 0.8, outPerMTok: 1.0 },
    label: "Qwen2.5-VL 72B Instruct · via OpenRouter",
    apiName: "qwen/qwen2.5-vl-72b-instruct",
    capabilities: ["text", "vision"],
    note: "The previous Qwen generation. Listed because it is widely reported on for document OCR; the 3-series above supersedes it and costs less.",
    readiness: "not_ready",
    holdReason: "Held until the Thai comparison in S0 has run. No page in this corpus has been scored against it.",
  },
  {
    id: "openrouter-glm-4-6v",
    provider: "openrouter",
    pricing: { inPerMTok: 0.3, outPerMTok: 0.9 },
    label: "GLM-4.6V · via OpenRouter",
    apiName: "z-ai/glm-4.6v",
    capabilities: ["text", "vision"],
    note: "MEASURED NOT TO WORK on this transport: answers 200 and returns an empty content array for an image block, so the call bills and yields nothing.",
    readiness: "not_ready",
    holdReason:
      "Probed 2026-08-02 through the same Anthropic-shaped endpoint this client posts to: it returned HTTP 200 with NO text content for an image that Claude and Qwen both read correctly, and still charged $0.000064. A model that bills and returns nothing is worse than one that errors, because the run records a failure with a cost attached. There is no second transport to try it on: Karant speaks only /v1/messages, deliberately, so this stays held until the model works there.",
  },
  {
    id: "openrouter-nemotron-nano-vl-free",
    provider: "openrouter",
    pricing: { inPerMTok: 0, outPerMTok: 0 },
    label: "Nemotron Nano 12B VL (free) · via OpenRouter",
    apiName: "nvidia/nemotron-nano-12b-v2-vl:free",
    capabilities: ["text", "vision"],
    note: "MEASURED NOT TO WORK on this transport: 200 with an empty content array, same as GLM-4.6V. Free, and free of output.",
    readiness: "not_ready",
    holdReason:
      "Probed 2026-08-02: HTTP 200 with no text content for an image block, on the endpoint this client uses. Costs nothing, which is the only reason it is less harmful than GLM-4.6V rather than more. Free-tier routing also carries no availability guarantee, so it could not be a default even once it works.",
  },

  // --- Azure -------------------------------------------------------------
  {
    id: "azure-prebuilt-layout",
    provider: "azure",
    label: "Document Intelligence · prebuilt-layout",
    apiName: "prebuilt-layout",
    capabilities: ["ocr"],
    returnsCoordinates: true,
    note: "Returns spans, polygons and per-cell table indices in one call. Use the S0 tier — F0 caps the response at the first two pages per request.",
    readiness: "not_ready",
    holdReason:
      "Azure Document Intelligence is not configured — AZURE_DOCINTEL_ENDPOINT and _KEY are blank. Until they are, select one of the vision models on this step: they read the same pages and have already transcribed all 92 scan-only pages in this corpus. What you give up is coordinates. Vision output is stored citable = false and can never be quoted, and only Azure makes a scanned citation clickable.",
  },

  // --- Cloudflare --------------------------------------------------------
  {
    id: "bge-m3",
    provider: "cloudflare",
    label: "BGE-M3",
    apiName: "@cf/baai/bge-m3",
    capabilities: ["embedding"],
    note: "1024 dimensions. MIRACL Thai nDCG@10 of 82.6 against 65.2 for OpenAI text-embedding-3-large. Free tier covers ~9.3M tokens/day.",
    readiness: "ready",
  },
] as const;

export const MODELS_BY_ID: ReadonlyMap<string, Model> = new Map(
  MODELS.map((m) => [m.id, m]),
);

// ---------------------------------------------------------------------------
// Components — every place in the system that calls a model
// ---------------------------------------------------------------------------

export type ComponentId =
  | "ocr"
  | "vision_caption"
  | "table_extract"
  | "embedding"
  | "answer"
  | "factory_v2";

export interface AiComponent {
  id: ComponentId;
  /** Pipeline step as printed in docs/diagrams/karant-agents.html, for cross-reference. */
  step: string;
  label: string;
  purpose: string;
  /**
   * The kind of model this step natively wants.
   *
   * `accepts` widens it where a step is genuinely served by more than one kind
   * — see `ocr`, where Azure returns coordinates and a vision model returns
   * text alone. `capability` stays the ideal; `accepts` is what the picker
   * actually lists.
   */
  capability: Capability;
  accepts?: readonly Capability[];
  /**
   * Models held for THIS step only, with the reason.
   *
   * `Model.readiness` is global and some holds are not. Sonnet 5 through
   * OpenRouter is unproven for CITATION OFFSETS — decisive on the answers path,
   * meaningless for transcription. Marking the model not_ready would hold it
   * everywhere; leaving it plainly ready would lose the warning where it counts.
   * The hold belongs to the pairing, so it is recorded on the pairing.
   */
  heldModels?: Readonly<Record<string, string>>;
  /** Ships pointed at this model unless the org has chosen otherwise. */
  defaultModelId: string;
  readiness: Readiness;
  /** Present only when readiness is not_ready. Explains the hold. */
  holdReason?: string;
  /** Roughly what one project ingest costs on the default model. */
  costPerProjectUsd: number | null;
}

export const AI_COMPONENTS: readonly AiComponent[] = [
  {
    id: "factory_v2",
    /*
      `step` cross-references docs/diagrams/karant-agents.html, and this component is
      not in it — the workflow agent came from the Grand Unified Human Work
      Model, not the ingest pipeline. Saying "V2" is honest about that; putting
      a plausible number here would point a reader at a step that says something
      else.
    */
    step: "V2",
    label: "Workflow Agent",
    purpose:
      "Runs a workflow's eleven cognitive stations for one brief, and stops at the decision points a person owns — three of eleven on Feature Development. It drafts; it executes nothing. Whatever it produces has not been built, run or tested, and the run card says so.",
    capability: "text",
    /*
      Sonnet rather than Haiku or Opus. The stations that call a model are the
      reasoning ones — interpret a brief, weigh trade-offs, propose an approach —
      which Haiku is thin for, and Opus prices per station across eleven of them.
      An org that disagrees changes it in /admin; that is what this row is for.
    */
    defaultModelId: "openrouter-claude-sonnet-5",
    /*
      READY as of the station calls landing. It was `not_ready` while the picker
      stored a choice nothing spent — marking it ready then would have claimed a
      path that was not wired, and `assertReady` exists so that claim is enforced
      at the point of spend rather than rendered in a UI.

      What it is ready TO DO is draft. It still runs nothing.
    */
    readiness: "ready",
    /*
      Null, not a guess. Nothing has run, so there is no measured figure — and
      every other number in this file was measured. A plausible estimate here
      would be the only invented one.
    */
    costPerProjectUsd: null,
  },
  {
    id: "ocr",
    step: "7",
    label: "OCR Reader",
    purpose:
      "Reads Thai text from scanned pages — the 81 of 551 pages measured to have no text layer. Two kinds of model can do it and they do not make the same promise. Azure returns text WITH coordinates, so a citation can be highlighted on the page and quoted. A vision model returns text alone, so its output is stored citable = false: searchable, never quotable.",
    /*
      ONE STEP, TWO KINDS OF MODEL — merged 2026-08-02, and this note records
      what the merge gave up.

      This was two components: `ocr` (Azure, held) and `vision_ocr` at step 7b
      (a vision model, ready). The reasoning was sound as far as it went — only
      Azure returns polygons, S5 needs a polygon to draw a box on a scanned
      page, so letting a vision model be selected "for OCR" risked a stopgap
      inheriting a guarantee it cannot make.

      What it missed is what the two rows looked like on screen. The step named
      "OCR Reader" read `not ready` with nothing to choose, while the thing that
      had already transcribed all 92 scan-only pages in this corpus sat in a
      separate row below it. That reads as "scanned pages do not work" — and it
      was reported as exactly that, twice.

      So the two rows are one row, and the guarantee is attached to the MODEL
      instead of to the component, which is where it belonged: it is the model
      that does or does not return coordinates. Selecting a vision model here
      does NOT make its output citable. `ocr-run.ts` forces `citable = false` on
      every chunk it writes and `npm run ocr-checks` asserts it; the flag is not
      reachable from this file.
    */
    capability: "ocr",
    accepts: ["ocr", "vision"],
    /*
      Defaults to the vision route because that is what is configured and what
      has actually run. Azure stays listed and stays held, so the day the
      credentials land it is one choice here rather than a code change.
    */
    defaultModelId: "openrouter-claude-haiku-4-5",
    readiness: "ready",
    /*
      Measured, not modelled: the OCR suite billed $0.577 for 4 pages at Opus 5
      pricing — $0.144 a page against Azure's $0.01, roughly 14x. Haiku is the
      default because transcription is character reading rather than reasoning.

      The number below is the AZURE-tier estimate for one project. The vision
      route costs more, and this field holds one figure while the step now has
      two prices — the invoice settles which was paid.
    */
    costPerProjectUsd: 0.78,
  },
  {
    id: "vision_caption",
    step: "10b",
    label: "Vision Captioner",
    purpose:
      "Describes embedded images that contain no extractable text — diagrams, screenshots, photographs. Runs after the free filter cascade cuts 1,658 images to roughly 363.",
    capability: "vision",
    /*
      OpenRouter by default, not Anthropic direct.

      The hold this replaced said "on hold with OCR … still under review". That
      review happened: the product owner chose OpenRouter for the demo, the
      disclosure in 0023 was acknowledged, and this has since captioned the real
      corpus — 215 embedded images filtered to 126, 117 captions, $0.18.
      Leaving it marked not_ready described a decision that had already been
      made.
    */
    defaultModelId: "openrouter-claude-haiku-4-5",
    readiness: "ready",
    /*
      Measured, not modelled: $0.1807 for the 117 captions the corpus actually
      produced. PHASE-1's $0.94 assumed ~363 images from Azure `output=figures`;
      OOXML media alone yields fewer, and PDF figures are still to come.
    */
    costPerProjectUsd: 0.19,
  },
  {
    id: "table_extract",
    step: "15",
    label: "Table Extractor",
    purpose:
      "Pulls spreadsheet and document tables into real SQL rows — defects, test cases, risks, payment milestones, SLA terms. A text task, not a vision one: the input is already-parsed cells.",
    capability: "text",
    defaultModelId: "claude-haiku-4-5",
    readiness: "ready",
    costPerProjectUsd: 0.3,
  },
  {
    id: "embedding",
    step: "14 / 21",
    label: "Embedder",
    purpose:
      "Turns chunks and queries into 1024-dimension vectors for semantic search. Used on both the ingest side and the query side — they must stay on the same model or the vector space splits.",
    capability: "embedding",
    defaultModelId: "bge-m3",
    readiness: "ready",
    costPerProjectUsd: 0,
  },
  {
    id: "answer",
    step: "24",
    label: "Answer Generator",
    purpose:
      "Writes the answer with citations that resolve back to a page, clause or cell. This is the product.",
    capability: "text",
    defaultModelId: "claude-sonnet-5",
    readiness: "ready",
    /*
      Moved here from `openrouter-claude-sonnet-5`'s global readiness flag. This
      is the step the concern was ever about: citations that resolve to a char
      offset. An off-by-N in offset marshalling through a proxy returns a
      schema-valid response with silently wrong highlights — which is this
      product's worst failure mode wearing a green tick.
    */
    heldModels: {
      "openrouter-claude-sonnet-5":
        "Sonnet 5 through OpenRouter is not cleared for the answers path. char_location citation fidelity through a proxy has never been demonstrated on Thai, and an off-by-N in offset marshalling returns a schema-valid response with silently wrong highlights. It is cleared for transcription, which produces no offsets.",
    },
    costPerProjectUsd: null,
  },
] as const;

export const COMPONENTS_BY_ID: ReadonlyMap<ComponentId, AiComponent> = new Map(
  AI_COMPONENTS.map((c) => [c.id, c]),
);

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

export interface ResolvedModel {
  component: AiComponent;
  model: Model;
  /** True when the org picked this; false when it fell back to the default. */
  chosen: boolean;
  /** Component, model, and the component-model pairing. Any hold blocks the call. */
  readiness: Readiness;
  holdReason?: string;
}

/**
 * Which models an operator may pick for a component. Capability must match, so
 * an embedding model can never be selected for the answer path.
 */
/** What a component will accept: `accepts` if set, else its native capability. */
export function acceptedCapabilities(component: AiComponent): readonly Capability[] {
  return component.accepts ?? [component.capability];
}

/**
 * Whether a model may serve a component. THE ONE DEFINITION.
 *
 * This rule lived in two places — `modelsFor` filtering the admin picker, and
 * `admin/ai-actions.ts` refusing a hand-crafted POST — and the copies drifted
 * the moment `accepts` widened step 7. The picker offered Claude Haiku 4.5 for
 * OCR Reader while the server action refused the very same choice with
 * `Claude Haiku 4.5 cannot do "ocr"`, so the screen contradicted itself and the
 * selection could not be saved.
 *
 * The server action is right to re-check: the UI is presentation and the action
 * is the boundary. It just has to check the SAME rule, so both now call this.
 */
export function modelAccepted(component: AiComponent, model: Model): boolean {
  const accepted = acceptedCapabilities(component);
  return model.capabilities.some((c) => accepted.includes(c));
}

/**
 * Is this a Claude model?
 *
 * -----------------------------------------------------------------------------
 * DERIVED, NEVER A LIST OF IDS
 * -----------------------------------------------------------------------------
 *
 * Factory V2 offers "produce a CLAUDE.md" only when a Claude model is running
 * the line, and the obvious implementation is a set of ids. That set would be
 * a fourth place a model id lives, and it would be WRONG the day somebody adds
 * `claude-opus-6` — silently, by omission, which is the failure mode where the
 * checkbox greys out for a model that is plainly Claude and nothing explains it.
 *
 * Two routes reach the same weights and they do not look alike:
 *
 *   direct      provider `anthropic`, apiName `claude-sonnet-5`
 *   OpenRouter  provider `openrouter`, apiName `anthropic/claude-sonnet-5`
 *
 * so the test is the provider OR the vendor prefix on the wire name — both read
 * off the catalogue row, which is the one place a model is described.
 *
 * `apiName` and not `label`: the label is prose for a picker and nothing stops
 * it being reworded. The wire name is the thing the vendor answers to.
 */
export function isClaudeModel(model: Pick<Model, "provider" | "apiName">): boolean {
  return model.provider === "anthropic" || model.apiName.startsWith("anthropic/");
}

export function modelsFor(componentId: ComponentId): Model[] {
  const component = COMPONENTS_BY_ID.get(componentId);
  if (!component) return [];
  // Widened, not abandoned: an embedding model still can never be selected for
  // the answer path.
  return MODELS.filter((m) => modelAccepted(component, m));
}

/**
 * Resolve the model a component should use, given whatever the org has saved.
 *
 * A stored choice that is not in the catalogue — a model retired since it was
 * saved — falls back to the default rather than throwing. Throwing here would
 * take down ingest for every tenant the moment a model id is renamed.
 */
export function resolveModel(
  componentId: ComponentId,
  savedModelId?: string | null,
): ResolvedModel | null {
  const component = COMPONENTS_BY_ID.get(componentId);
  if (!component) return null;

  const allowed = modelsFor(componentId);
  const saved = savedModelId ? allowed.find((m) => m.id === savedModelId) : undefined;
  const model = saved ?? MODELS_BY_ID.get(component.defaultModelId);
  if (!model) return null;

  /*
    A hold now comes from three places, and each has to report its OWN reason.

    The blanket `component.holdReason` answered for all of them. That was
    correct while a held component was the only case. It became actively
    misleading once a ready component could offer a held model: choosing Gemini
    on a working step reported the reason Azure was unconfigured, which sends
    the operator to fix a credential that has nothing to do with it.
  */
  const pairHold = component.heldModels?.[model.id];
  const componentHeld = component.readiness === "not_ready";
  const onHold = componentHeld || model.readiness === "not_ready" || Boolean(pairHold);

  // Component first: if the whole step is held, the model's own reason is
  // beside the point. Then the pairing, which is more specific than the model.
  const reason = componentHeld ? component.holdReason : pairHold ?? model.holdReason;

  return {
    component,
    model,
    chosen: Boolean(saved),
    readiness: onHold ? "not_ready" : "ready",
    holdReason: onHold ? reason ?? `${model.label} is not ready for use yet.` : undefined,
  };
}

/**
 * Throw-if-not-ready guard for call sites. Every function that is about to
 * spend money on a vendor calls this first, so "not ready" is enforced at the
 * point of spend and not merely rendered in the UI.
 */
export class ComponentNotReadyError extends Error {
  readonly componentId: ComponentId;
  constructor(componentId: ComponentId, reason: string) {
    super(reason);
    this.name = "ComponentNotReadyError";
    this.componentId = componentId;
  }
}

export function assertReady(resolved: ResolvedModel): void {
  if (resolved.readiness === "not_ready") {
    throw new ComponentNotReadyError(
      resolved.component.id,
      resolved.holdReason ?? NOT_READY_NOTE,
    );
  }
}
