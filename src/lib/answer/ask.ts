import { answerQuestion, type OutputLanguage } from "@/lib/answer/answer";
import { retrieve } from "@/lib/answer/retrieve";
import { resolveModel, MODELS_BY_ID, COMPONENTS_BY_ID, modelAccepted } from "@/lib/ai/catalogue";
import type { Ctx } from "@/lib/api/ctx";

/**
 * Ask a question of a client's documents.
 *
 * ---------------------------------------------------------------------------
 * NO CLEARANCE CHECK, AND NO PROJECT CHECK
 * ---------------------------------------------------------------------------
 *
 * The project ids arrive from a form and are not validated here on purpose.
 * `karant_search` asserts that every id resolves to ONE client and that the
 * resolved count equals the requested count — an id the caller cannot see is not
 * silently dropped, the call fails. RLS decides what `retrieve` can read.
 * Re-checking here would be a second copy of a rule that also has to protect the
 * MCP server, and the copy is the one that drifts.
 *
 * ---------------------------------------------------------------------------
 * THE ORDER IS THE PRODUCT
 * ---------------------------------------------------------------------------
 *
 * `answerQuestion` runs the coverage gate BEFORE retrieval, derives which
 * document types the question rests on, and validates every citation against
 * the chunks actually retrieved. None of that is re-implemented here; this
 * action exists to bind a form to it and to hand the result back in a shape a
 * page can render.
 */

export type AskResult =
  | { kind: "error"; message: string }
  | {
      kind: "answered";
      prose: string;
      citationSource: "native" | "quoted-spans";
      citations: { documentId: string; chunkId: string; filename: string; page: number | null; quote: string; citable: boolean; attached: boolean }[];
      uncited: string[];
      dropped: { reason: string; detail: string }[];
      evidenceCount: number;
      /** Reader-attached files that joined the evidence. Provenance, see answer.ts. */
      attachmentsUsed: number;
      usd: number | null;
      model: string;
      /** Shown to the reader: which model answered, and its exact API name. */
      modelLabel: string;
      modelApiName: string;
      /** Refusals overridden by demo mode. Non-empty means this is not a real answer. */
      demoRelaxed: string[];
    }
  | {
      kind: "silent";
      sentence: string;
      evidenceCount: number;
      /** Reader-attached files that joined the evidence. Provenance, see answer.ts. */
      attachmentsUsed: number;
      /** Present when the model DID quote and every span failed validation. */
      dropped: { reason: string; detail: string }[];
    }
  | { kind: "absent"; sentence: string; missingFiles: string[] }
  | { kind: "pending"; sentence: string };

export type AskInput = {
  projectIds: string[];
  question: string;
  /** Overrides the org's saved model FOR THIS QUESTION ONLY. Writes nothing. */
  modelOverride?: string | null;
  /** Requests demo mode. Granted only if the SERVER agrees it is not production. */
  demo?: boolean;
  /**
   * Prose language for this answer. Quotations are never translated whichever is
   * chosen — see `LANGUAGE_RULE` in `answer.ts`. Validated against the union
   * rather than passed through: this reaches a prompt, and an arbitrary string
   * from a browser has no business doing that.
   */
  language?: OutputLanguage;
  /**
   * Files the reader attached to this question. Text already extracted by
   * `readAttachment`, which is the only thing that reads bytes — this operation
   * receives text so a question stays a question and not an upload.
   */
  attachments?: { name: string; text: string }[];
};

export async function ask(ctx: Ctx, input: AskInput): Promise<AskResult> {
  const { projectIds, question, modelOverride, demo, language, attachments } = input;
  const { t, supabase } = ctx;
  const q = (question ?? "").trim();
  if (!q) return { kind: "error", message: t("act.ask.noQuestion") };
  if (!projectIds?.length) return { kind: "error", message: t("act.ask.noProject") };

  /*
    DEMO MODE IS DECIDED HERE, FROM THE SERVER'S OWN ENVIRONMENT.

    The toggle in the browser is a request, not a grant. `NEXT_PUBLIC_APP_ENV`
    is compiled into the client bundle and is readable and forgeable by anyone
    with dev tools, so it may decide whether a BUTTON is drawn and must never
    decide what the server does. Read again here, server-side, and a value that
    is not explicitly non-production refuses.
  */
  const demoAllowed = demoModeAvailable();
  const demoMode = Boolean(demo) && demoAllowed;

  /*
    The org's own selection for the answer step, not a hard-coded model. A
    tenant that has chosen differently gets what it chose; one that has not gets
    the catalogue default, and `resolveModel` says which.
  */
  const { data: settings } = await supabase
    .from("ai_settings")
    .select("component_id, model_id")
    .in("component_id", ["answer"]);
  const saved = settings?.[0]?.model_id ?? null;

  /*
    A PER-QUESTION OVERRIDE, WHICH WRITES NOTHING.

    Changing the org's model is an admin action with a sub-processor disclosure
    and an append-only audit trail (0006, 0023). Asking one question with a
    different model is not that, and must not quietly become it — so the choice
    is validated here and used once. `ai_settings` is untouched.

    It is still validated, because "the UI only offered ready models" is not a
    boundary: a hand-made POST has to be refused too.
  */
  let chosenId = saved;
  if (modelOverride) {
    const component = COMPONENTS_BY_ID.get("answer");
    const model = MODELS_BY_ID.get(modelOverride);
    if (!component || !model)
      return { kind: "error", message: t("act.ask.unknownModel", { id: modelOverride }) };
    if (!modelAccepted(component, model)) {
      return { kind: "error", message: t("act.ask.cannotAnswer", { model: model.label }) };
    }
    if (model.readiness === "not_ready" || component.heldModels?.[model.id]) {
      const why = (component.heldModels?.[model.id] ?? model.holdReason ?? "").trim();
      return {
        kind: "error",
        message: t("act.ask.modelOnHold", { model: model.label, reason: why.slice(0, 200) }),
      };
    }
    chosenId = model.id;
  }

  const picked = resolveModel("answer", chosenId);
  if (!picked) return { kind: "error", message: t("act.ask.noModel") };

  /*
    REFUSE A HELD MODEL RATHER THAN CALLING IT.

    `resolveModel` falls back to the component default when nothing is saved,
    and that default is an Anthropic-direct model which is held while no
    ANTHROPIC_API_KEY exists. Without this, an org that never chose a model
    would send every question to a route that cannot answer, and the failure
    would arrive as a vendor error rather than as a sentence anyone can act on.
  */
  if (picked.readiness === "not_ready") {
    return {
      kind: "error",
      message: t("act.ask.answerOnHold", {
        model: picked.model.label,
        reason: (picked.holdReason ?? "").slice(0, 200),
      }),
    };
  }

  try {
    /*
      WHO PAYS. 0074, #93: this path spent `generation` money and wrote nothing
      to `usage_ledger`, which made every org's cap read high for every other
      caller. The org comes from the Ctx rather than from the form — a browser
      naming its own billing org is not a boundary.
    */
    const orgId = await ctx.getOrgId();
    if (!orgId) return { kind: "error", message: t("act.ask.noProject") };

    const result = await answerQuestion({
      supabase,
      projectIds,
      question: q,
      modelId: picked.model.id,
      /*
        ONE project id, or none. `spend_caps` is keyed on (org, project, kind)
        with an org-wide default, and a question may span several projects —
        there is no honest way to charge one of them. Passing null bills the
        ORG-WIDE line, which is the only cap that is true for a multi-project
        question. A single-project question names its project so a per-project
        ceiling still applies.
      */
      spend: { orgId, projectId: projectIds.length === 1 ? projectIds[0] : null },
      demoMode,
      language: language === "th" || language === "auto" ? language : "en",
      /*
        Bounded here as well as in the reader. `readAttachment` caps one file;
        this caps the set, because nothing stops a browser calling the action
        directly with twenty of them.
      */
      attachments: (attachments ?? []).slice(0, 5).map((a) => ({
        name: String(a.name).slice(0, 200),
        text: String(a.text).slice(0, 40_000),
      })),
      retrieve: async (question) => {
        const ev = await retrieve({ supabase, projectIds, question });
        return { chunks: ev.chunks };
      },
    });

    /*
      Every non-answering state is handled explicitly, so `answered` is what
      remains rather than what is assumed. `failed` was missed on the first pass
      and TypeScript caught it — an unhandled state would have fallen through to
      the answered branch and rendered an answer that does not exist.
    */
    if (result.state === "failed") return { kind: "error", message: result.sentence };
    if (result.state === "absent") {
      /*
        `missingFiles` lives only on the refusing verdicts — a `proceed` verdict
        has no such field, which is why this narrows rather than reaching for it.
      */
      const missingFiles =
        result.verdict && "missingFiles" in result.verdict ? result.verdict.missingFiles : [];
      return { kind: "absent", sentence: result.sentence, missingFiles };
    }
    if (result.state === "pending") return { kind: "pending", sentence: result.sentence };
    if (result.state === "silent") {
      /*
        The DROPPED list travels with a silent refusal, not only with an answer.

        Measured in the browser 2026-08-03: an English chip on `GIT Conf`
        retrieved eight passages, the model answered, every quotation failed
        validation, and the page said "the passages searched do not contain the
        text the answer relied on" — with nothing to inspect. The refusal was
        correct (the project holds exactly one mention of ค่าปรับ, in a
        non-quotable OCR transcription) but it was unauditable, which is the one
        thing a refusal in this product may not be.
      */
      return {
        kind: "silent",
        sentence: result.sentence,
        evidenceCount: result.evidence?.length ?? 0,
        attachmentsUsed: result.attachmentsUsed,
        dropped: (result.dropped ?? []).map((d) => ({ reason: d.reason, detail: d.detail })),
      };
    }

    return {
      kind: "answered",
      prose: result.prose,
      attachmentsUsed: result.attachmentsUsed,
      citationSource: result.citationSource,
      citations: result.citations.map((v: (typeof result.citations)[number]) => ({
        documentId: v.chunk.document_id,
        chunkId: String(v.chunk.id),
        filename: v.chunk.filename,
        page: v.chunk.page_index ?? null,
        quote: v.citedText,
        citable: v.chunk.citable !== false,
        /*
          Carried so the citation list can say so. An attachment has no indexed
          document, so it gets no link — and a reader must be able to tell a
          quotation from their own attached copy apart from one their colleagues
          can also open.
        */
        attached: v.chunk.anchor_kind === "attachment",
      })),
      uncited: result.uncited,
      demoRelaxed: result.demoRelaxed ?? [],
      dropped: result.dropped.map((d: (typeof result.dropped)[number]) => ({ reason: d.reason, detail: d.detail })),
      evidenceCount: result.evidence.length,
      modelLabel: picked.model.label,
      modelApiName: picked.model.apiName,
      usd: result.usd ?? null,
      model: result.model,
    };
  } catch (e) {
    /*
      An unexpected failure REFUSES rather than rendering a partial answer.
      Everything above this line either answers with citations or declines with
      a reason; a half-rendered answer would be the one output with no provenance
      at all.
    */
    return { kind: "error", message: (e as Error).message.slice(0, 300) };
  }
}

/**
 * Render an answer as a Markdown file, provenance included.
 *
 * Server-side rather than client code, for one reason: the digest is a
 * sha256 from `node:crypto`. Computing it in the browser would put the function
 * that proves an export genuine into the same bundle as the page that displays
 * it, where anyone can watch it work — and a checksum you can trivially
 * recompute over edited content is decoration.
 *
 * `generatedAt` is read HERE, at the boundary, so `renderExport` stays pure and
 * the same answer always renders identically in a test.
 */
export async function exportAnswer(input: {
  question: string;
  prose: string;
  citations: { documentId: string; chunkId: string; filename: string; page: number | null; quote: string; citable: boolean; attached: boolean }[];
  uncited: string[];
  dropped: { reason: string; detail: string }[];
  modelLabel: string;
  modelApiName: string;
  citationSource: "native" | "quoted-spans";
  projects: { id: string; name: string }[];
  evidenceCount: number;
}): Promise<string> {
  const { renderExport } = await import("@/lib/answer/export");
  return renderExport({
    question: input.question,
    prose: input.prose,
    citations: input.citations,
    uncited: input.uncited,
    dropped: input.dropped,
    model: input.modelLabel,
    modelApiName: input.modelApiName,
    citationSource: input.citationSource,
    projects: input.projects,
    evidenceCount: input.evidenceCount,
    generatedAt: new Date().toISOString(),
  });
}

/**
 * Whether demo mode may be offered at all.
 *
 * Exported so the page can decide whether to render the toggle, and used again
 * inside `ask` so that decision is never the one that matters. Anything other
 * than an explicit non-production value is treated as production — an unset
 * variable in a deployment nobody labelled must not unlock this.
 */
export function demoModeAvailable(): boolean {
  const env = (process.env.NEXT_PUBLIC_APP_ENV ?? "").trim().toLowerCase();
  return env !== "" && env !== "prod" && env !== "production";
}
