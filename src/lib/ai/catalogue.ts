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

export type ProviderId = "anthropic" | "azure" | "cloudflare" | "openrouter";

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
}

export const MODELS: readonly Model[] = [
  // --- Anthropic ---------------------------------------------------------
  {
    id: "claude-sonnet-5",
    provider: "anthropic",
    label: "Claude Sonnet 5",
    apiName: "claude-sonnet-5",
    capabilities: ["text", "vision"],
    note: "Default for answers. Native document citations returning char_location and page_location.",
    readiness: "ready",
  },
  {
    id: "claude-opus-5",
    provider: "anthropic",
    label: "Claude Opus 5",
    apiName: "claude-opus-5",
    capabilities: ["text", "vision"],
    note: "Escalate here only if the eval harness shows a citation-quality gap. Costs more per token.",
    readiness: "ready",
  },
  {
    id: "claude-haiku-4-5",
    provider: "anthropic",
    label: "Claude Haiku 4.5",
    apiName: "claude-haiku-4-5",
    capabilities: ["text", "vision"],
    note: "Default for captioning and structured extraction. Images bill at roughly (w x h) / 750 tokens — downsample first.",
    readiness: "ready",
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
    label: "Claude Haiku 4.5 · via OpenRouter",
    apiName: "anthropic/claude-haiku-4-5",
    capabilities: ["text", "vision"],
    note: "Identical model to the direct Anthropic route — same weights, same output. What changes is that OpenRouter sits in the path. No cost saving under BYOK; this exists for operators who already centralise billing there.",
    readiness: "ready",
  },
  {
    id: "openrouter-claude-sonnet-5",
    provider: "openrouter",
    label: "Claude Sonnet 5 · via OpenRouter",
    apiName: "anthropic/claude-sonnet-5",
    capabilities: ["text", "vision"],
    note: "Answers path. NOT recommended in Phase 1: char_location citation fidelity through a proxy has never been demonstrated on Thai, and an off-by-N in offset marshalling returns a schema-valid response with silently wrong highlights.",
    readiness: "not_ready",
  },
  {
    id: "openrouter-claude-opus-5",
    provider: "openrouter",
    label: "Claude Opus 5 · via OpenRouter",
    apiName: "anthropic/claude-opus-5",
    capabilities: ["text", "vision"],
    note: "Identical model to the direct Anthropic route. Costs more per token than Haiku or Sonnet — worth it only where the eval harness shows a quality gap, not by default.",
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
  },

  // --- Azure -------------------------------------------------------------
  {
    id: "azure-prebuilt-layout",
    provider: "azure",
    label: "Document Intelligence · prebuilt-layout",
    apiName: "prebuilt-layout",
    capabilities: ["ocr"],
    note: "Returns spans, polygons and per-cell table indices in one call. Use the S0 tier — F0 caps the response at the first two pages per request.",
    readiness: "not_ready",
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
  | "vision_ocr"
  | "vision_caption"
  | "table_extract"
  | "embedding"
  | "answer";

export interface AiComponent {
  id: ComponentId;
  /** Pipeline step as printed in prompt/karant-agents.html, for cross-reference. */
  step: string;
  label: string;
  purpose: string;
  capability: Capability;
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
    id: "ocr",
    step: "7",
    label: "OCR Reader",
    purpose:
      "Reads Thai text from scanned pages, with coordinates and table cell indices. Runs only on pages that have no text layer — 81 of 551 measured.",
    capability: "ocr",
    defaultModelId: "azure-prebuilt-layout",
    readiness: "not_ready",
    holdReason:
      "On hold pending a decision. The pipeline classifies and routes scanned pages correctly, then stops and marks them awaiting OCR rather than calling a vendor.",
    costPerProjectUsd: 0.78,
  },
  {
    /*
      A SEPARATE COMPONENT FROM `ocr`, DELIBERATELY.

      The obvious move is to let a vision model be selected for `ocr`. It is
      wrong, and the capability system already says so: `ocr` requires
      capability "ocr", and a vision model does not have it — not as a
      technicality, but because Azure DI returns text WITH POLYGONS AND SPANS
      and a vision model returns text alone.

      That difference is the citation contract. S5 requires clicking a citation
      on a scanned page to draw a bbox on the rendered image; nothing here can
      serve that. And a language model reading Thai produces fluent text that
      may be NEARLY what the page said — a paraphrase presented as a quotation
      is a fabricated citation that looks checked.

      So this is its own component, its output is stored `citable = false`, and
      `ocr` stays `not_ready` pointing at Azure. Merging them would let a
      stopgap quietly inherit a guarantee it cannot make.
    */
    id: "vision_ocr",
    step: "7b",
    label: "Vision Transcriber (stopgap)",
    purpose:
      "Transcribes scan-only pages with a vision model so they are searchable at all. Produces NO bounding boxes, so its output is stored citable = false: it may inform an answer and may never be quoted. A stopgap for OCR Reader, not a replacement.",
    capability: "vision",
    defaultModelId: "openrouter-claude-haiku-4-5",
    readiness: "ready",
    /*
      Measured, not estimated: the OCR suite billed $0.577 for 4 pages at Opus 5
      pricing — $0.144 a page against Azure's $0.01, roughly 14x. Haiku is the
      default because this is a transcription task, where the work is reading
      characters rather than reasoning about them.
    */
    costPerProjectUsd: 0.9,
  },
  {
    id: "vision_caption",
    step: "10b",
    label: "Vision Captioner",
    purpose:
      "Describes embedded images that contain no extractable text — diagrams, screenshots, photographs. Runs after the free filter cascade cuts 1,658 images to roughly 363.",
    capability: "vision",
    defaultModelId: "claude-haiku-4-5",
    readiness: "not_ready",
    holdReason:
      "On hold with OCR. Both serve the image and scanned-page file types that are still under review.",
    costPerProjectUsd: 0.94,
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
  /** Component readiness AND model readiness. Either being on hold blocks the call. */
  readiness: Readiness;
  holdReason?: string;
}

/**
 * Which models an operator may pick for a component. Capability must match, so
 * an embedding model can never be selected for the answer path.
 */
export function modelsFor(componentId: ComponentId): Model[] {
  const component = COMPONENTS_BY_ID.get(componentId);
  if (!component) return [];
  return MODELS.filter((m) => m.capabilities.includes(component.capability));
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

  const onHold = component.readiness === "not_ready" || model.readiness === "not_ready";

  return {
    component,
    model,
    chosen: Boolean(saved),
    readiness: onHold ? "not_ready" : "ready",
    holdReason: onHold
      ? component.holdReason ?? `${model.label} is not ready for use yet.`
      : undefined,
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
