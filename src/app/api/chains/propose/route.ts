/**
 * Station 0's paid half. What a model can say about a request before it starts.
 *
 * prompt/CHAINS.md §4.2 (obligations), §4.3 (the plan), §4.4 (questions) and
 * §13.4 (auto-pick). §9 Phase 4 lists those as four unbuilt items; they are one
 * route, and the reason is money rather than tidiness — see below.
 *
 * -----------------------------------------------------------------------------
 * THE FREE ROUTE AND THIS ONE ARE SEPARATE ON PURPOSE
 * -----------------------------------------------------------------------------
 *
 * `api/chains/plan` costs nothing and can be called on every keystroke of a plan
 * editor, which §13.3 requires of the stops half. This one costs money and is
 * called when somebody presses a button that says so.
 *
 * Splitting them was not a convenience. If proposing and pricing were one
 * endpoint, either the price would sit behind a paid call — so a person editing
 * a plan pays to see what each edit costs — or the proposal would run on every
 * edit. Both are wrong, and the second is wrong in the expensive direction.
 *
 * -----------------------------------------------------------------------------
 * ONE MODEL CALL, THREE ANSWERS
 * -----------------------------------------------------------------------------
 *
 * Obligations, the proposed plan and the clarifying questions are three readings
 * of one paragraph. A model that has read it once produces all three for the
 * price of one, and three calls would be three times the money to learn what one
 * answer contains — the same argument `validatePlan` makes for returning every
 * problem at once rather than the first.
 *
 * -----------------------------------------------------------------------------
 * WHAT THE MODEL SAYS IS NOT WHAT GETS STORED
 * -----------------------------------------------------------------------------
 *
 * Every one of the three is validated before it touches the database:
 *
 *   obligations  every quote must be VERBATIM in the request, or it is dropped
 *                and the drop is reported. `chain-obligations.ts` says why at
 *                length; the short form is that an invented obligation gets
 *                planned for and then reported as worked on.
 *   plan         `validatePlan` — a line that cannot quote the request does not
 *                go in the plan, and an unknown line is refused outright.
 *   questions    kept, and flagged where unanchored. A question asserts nothing.
 *
 * -----------------------------------------------------------------------------
 * THIS ROUTE STARTS NOTHING
 * -----------------------------------------------------------------------------
 *
 * It writes a PROPOSAL onto a chain that is still `planning` and returns. No run
 * is created, no station is walked, `position` is untouched. A person reads what
 * came back, edits it, and starts the chain themselves — which is the one human
 * stop §4 requires, and the reason `plan_lines` is written here but `status` is
 * not.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { WORKFLOW_TYPES } from "@/lib/factory/v2-model";
import { validatePlan } from "@/lib/factory/chain-plan";
import {
  chainProposalSystem, validateObligations, validateQuestions, coverObligations,
  type ProposedObligation, type ProposedQuestion,
} from "@/lib/factory/chain-obligations";
import { estimateStationUsd } from "@/lib/factory/spend-estimate";
import { resolveModel } from "@/lib/ai/catalogue";
import { callModel } from "@/lib/ai/client";
import { recordUsage, usageKey } from "@/lib/usage/ledger";
import { spendAuthorize } from "@/lib/usage/authorize";
import { retrieve } from "@/lib/answer/retrieve";
import { appendRetrieved, stripRetrieved } from "@/lib/factory/chain-blocks";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * One reading of one request. Generous against §4's worked example, which is
 * four obligations, four lines and three questions — and deliberately not more,
 * because `maxTokens` is the ONLY exact term in the cost estimate and every
 * token of headroom is money the pre-flight has to reserve.
 */
const MAX_TOKENS = 4000;

/*
  =============================================================================
  RETRIEVAL, RUN ONCE HERE AND INHERITED BY EVERY STATION IN THE CHAIN
  =============================================================================

  A person asked for this in almost these words: picking a project on
  `/chains/new` implies its documents are in play, and until 2026-08-24 they
  never were — `runStation` reads no chunk, no document, nothing from the
  corpus. A request to "build the app described in these 52 files" produced an
  app describing nothing in them, confidently.

  The fix does not wire retrieval into Interpret, Plan, Execute and every other
  station separately. `api/chains/walk` passes `brief: chain.prompt` to EVERY
  station — so retrieving once, HERE, and folding what was found into the
  stored `prompt` itself means every station downstream inherits it for free,
  the same way a person's typed answer to a clarifying question already does.

  -----------------------------------------------------------------------------
  THIS IS TOP-K SEARCH, NOT "READ EVERY FILE"
  -----------------------------------------------------------------------------

  `retrieve()` returns the `RETRIEVE_LIMIT` best-matching passages for ONE
  query — the request text — not the corpus. A 52-document project is not
  digested; it is searched, the way `/ask` searches it. If the request shares
  no vocabulary with what the project actually contains (English "build me a
  Next.js app" against Thai procurement clauses, say), the search may surface
  little or nothing USEFUL even though the documents are indexed and ready —
  and that is reported, not hidden, exactly the "Silent" state CLAUDE.md's
  answer contract already has a name for.

  -----------------------------------------------------------------------------
  ONLY CITABLE TEXT IS QUOTED
  -----------------------------------------------------------------------------

  `RetrievedChunk.citable` is false for a chunk CLAUDE.md already refuses to
  quote elsewhere — garbled OCR, a corrupted glyph run. Folding an uncitable
  chunk into the request would let a plan quote it anyway, since `validatePlan`
  only checks that a quote is IN the request, not that the request's own words
  were trustworthy. Filtered out before anything is composed.

  -----------------------------------------------------------------------------
  THE BUDGET IS THE REQUEST'S OWN CEILING, MINUS WHAT IS ALREADY THERE
  -----------------------------------------------------------------------------

  `run_chains.prompt` is capped at 20000 characters (0065). Retrieved text
  shares that budget with the client's words and any clarifications already
  appended — it does not get its own allowance that could push the total over
  the CHECK and turn "read it" into a 500.
*/
const RETRIEVE_LIMIT = 6;
const RETRIEVE_PER_DOC_CAP = 2;
/**
 * How much of a chunk's own text decides whether it duplicates another.
 *
 * MEASURED on GIT Conf, 2026-08-24: `perDocCap` limits chunks per DOCUMENT, and
 * still returned three of six results as the same repeated Thai boilerplate
 * line — because the duplicate lived in TWO DIFFERENT spreadsheets, each
 * exporting the same "Risk Assessment of Project" header cell dozens of times.
 * A per-document cap cannot catch a duplicate that crosses documents.
 *
 * 150 characters is long enough that two genuinely different passages sharing
 * a generic opening phrase (a shared template header, say) still diverge
 * within the window, and short enough that comparing it costs nothing.
 */
const DEDUP_PREFIX_CHARS = 150;
/** Character budget for ONE quoted passage, so one long chunk cannot crowd out
 *  the rest of the picture. */
const RETRIEVE_CHUNK_CHARS = 800;

type RetrievalOutcome = {
  block: string;
  chunkCount: number;
  dense: boolean;
};

async function composeRetrievedBlock(args: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  projectIds: string[];
  question: string;
  coverageReady: boolean;
  coverageReason: string | null;
  /** How much room is left in the 20000-char ceiling for this block. */
  charBudget: number;
}): Promise<RetrievalOutcome> {
  const { supabase, projectIds, question, coverageReady, coverageReason, charBudget } = args;

  if (charBudget < 200) {
    /* Too little room to say anything useful. Reported rather than silently
       skipped — "no room left" is a different fact from "nothing found". */
    return {
      block: "The request was already near its length limit, so no search of " +
        "the project's documents was added.",
      chunkCount: 0,
      dense: false,
    };
  }

  const evidence = await retrieve({
    supabase, projectIds, question,
    limit: RETRIEVE_LIMIT, perDocCap: RETRIEVE_PER_DOC_CAP,
  });

  if (evidence.searchError) {
    return {
      block: `The search could not run: ${evidence.searchError}`,
      chunkCount: 0,
      dense: false,
    };
  }

  const citable = evidence.chunks.filter((c) => c.citable);

  if (citable.length === 0) {
    /*
      THREE DIFFERENT REASONS FOR AN EMPTY RESULT, AND THEY ARE NOT THE SAME
      SENTENCE. Reporting all three as "nothing found" is the exact failure
      CLAUDE.md's answer contract exists to prevent, one level up from an
      answer: Absent (never uploaded), Silent (indexed, does not address it),
      or simply not embedded yet.
    */
    if (!coverageReady) {
      return {
        block: `The project is not fully indexed yet (${coverageReason ?? "not ready"}), ` +
          "so this search could not draw on everything that may exist.",
        chunkCount: 0,
        dense: evidence.dense,
      };
    }
    return {
      block: evidence.embedError
        ? `Nothing matched — and only a lexical search ran: ${evidence.embedError}`
        : "The project's indexed documents are ready, and nothing in them matched this request.",
      chunkCount: 0,
      dense: evidence.dense,
    };
  }

  /*
    DEDUPLICATED ACROSS DOCUMENTS, BEFORE THE BUDGET LOOP.

    Compared on the SAME window for every chunk, and on the RAW text before
    the composition loop's own truncation — a difference that only shows up
    after character 800 is not a difference this signature is meant to catch,
    and comparing the full text costs nothing extra either way.

    The FIRST occurrence is kept. `search_chunks` returns its rows ranked, so
    "first" already means "the one the search considered the better match" —
    dropping a later duplicate never discards the stronger of the two.
  */
  const seenSignatures = new Set<string>();
  const deduped: typeof citable = [];
  for (const chunk of citable) {
    const signature = chunk.text.replace(/\s+/g, " ").trim().slice(0, DEDUP_PREFIX_CHARS);
    if (seenSignatures.has(signature)) continue;
    seenSignatures.add(signature);
    deduped.push(chunk);
  }
  const duplicateCount = citable.length - deduped.length;

  const lines: string[] = [];
  let used = 0;
  let included = 0;
  for (const chunk of deduped) {
    const text = chunk.text.slice(0, RETRIEVE_CHUNK_CHARS);
    const page = chunk.page_index !== null ? `, p.${chunk.page_index + 1}` : "";
    const line = `[FOUND-${String(included + 1).padStart(2, "0")}] "${text}" — ${chunk.filename}${page}`;
    /* +2 for the join newline this line will cost once appended. */
    if (used + line.length + 2 > charBudget) break;
    lines.push(line);
    used += line.length + 2;
    included += 1;
  }

  if (included === 0) {
    return {
      block: "The search found matching passages, but none fit in the space " +
        "left in the request.",
      chunkCount: 0,
      dense: evidence.dense,
    };
  }

  /*
    TWO DIFFERENT REASONS A FOUND PASSAGE IS ABSENT FROM THE LIST BELOW, SAID
    SEPARATELY. "Did not fit" and "was a duplicate of one already shown" are
    not the same fact, and merging them into one count would hide which is
    true — CLAUDE.md's rule for any bounded coverage: log what was dropped,
    not just that something was.
  */
  const omitted = deduped.length - included;
  const notes: string[] = [];
  if (duplicateCount > 0) {
    notes.push(`${duplicateCount} near-duplicate passage(s) were found and skipped.`);
  }
  if (omitted > 0) {
    notes.push(`${omitted} more matching passage(s) were found and did not fit.`);
  }

  return {
    block: lines.join("\n") + (notes.length ? `\n\n(${notes.join(" ")})` : ""),
    chunkCount: included,
    dense: evidence.dense,
  };
}

export async function POST(request: NextRequest) {
  try {
    return await propose(request);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : String(err),
        where: "chain-propose",
        stack: err instanceof Error ? err.stack?.split("\n").slice(0, 6) : undefined,
      },
      { status: 500 },
    );
  }
}

async function propose(request: NextRequest) {
  const supabase = await createClient();

  const { data: whoami, error: whoamiError } = await supabase.rpc("karant_whoami");
  if (whoamiError) return NextResponse.json({ error: whoamiError.message }, { status: 401 });
  const me = whoami?.[0];
  if (!me) return NextResponse.json({ error: "No organisation." }, { status: 403 });

  let chainId = "";
  let modelId: string | null = null;
  let effort: "high" | "max" | undefined;
  try {
    const body = await request.json();
    if (typeof body?.chainId === "string") chainId = body.chainId.trim();
    if (typeof body?.modelId === "string") modelId = body.modelId;
    if (body?.effort === "high" || body?.effort === "max") effort = body.effort;
  } catch { /* handled below */ }
  if (!chainId) return NextResponse.json({ error: "chainId is required." }, { status: 400 });

  /* RLS scopes this. A chain the caller cannot read is indistinguishable from
     one that does not exist, and 404 is the right answer to both. */
  const { data: chain, error: chainError } = await supabase
    .from("run_chains")
    .select("id, org_id, project_id, prompt, status, budget_usd, spend_usd")
    .eq("id", chainId)
    .maybeSingle();
  if (chainError) return NextResponse.json({ error: chainError.message }, { status: 500 });
  if (!chain) return NextResponse.json({ error: "No such chain." }, { status: 404 });

  /*
    ONLY A CHAIN THAT HAS NOT STARTED.

    Rewriting the plan of a running chain would move the ground under the walk —
    `position` indexes `plan_lines`, so a shorter plan makes the current line a
    different line. §1.4's rule that a run ENDS at a gate is what makes this
    cheap to enforce: there is no in-flight state to reconcile, only a status.
  */
  if (chain.status !== "planning") {
    return NextResponse.json(
      {
        error: `This chain is ${chain.status}. A proposal can only be made before it starts.`,
        status: chain.status,
      },
      { status: 409 },
    );
  }

  /* -------------------------------------------------------------------- §4.1 */
  /*
    THE COVERAGE GATE, BEFORE THE MODEL CALL AND NOT MERELY BEFORE THE CHAIN.

    `api/chains/plan` runs it too, and it runs here as well rather than being
    trusted from there: this endpoint spends money and nothing forces a caller to
    have visited the free one first. A gate that can be skipped by calling the
    other route is not a gate.

    It does NOT refuse. A request whose reference document was never uploaded is
    still worth reading — the obligations are what NAME the missing thing. What
    would be wrong is spending eleven stops building against it, and that is the
    human stop's decision, so the verdict travels with the proposal.
  */
  const { data: coverageRows, error: coverageError } = await supabase
    .rpc("check_coverage", { p_project_id: chain.project_id as string });
  if (coverageError) {
    return NextResponse.json(
      { error: `The coverage gate could not be read: ${coverageError.message}` }, { status: 500 });
  }
  const coverage = coverageRows?.[0];

  /* -------------------------------------------------------------------- §4.5 */
  const resolved = resolveModel("factory_v2", modelId);
  if (!resolved) {
    return NextResponse.json(
      { error: "No model is configured for the factory." }, { status: 409 });
  }
  if (!resolved.model.pricing) {
    /* spend-estimate.ts refuses an unpriced model rather than returning 0 — a
       zero passes every cap, which is a gate that never fires. */
    return NextResponse.json(
      { error: `${resolved.model.id} has no published price, so this call cannot be bounded.` },
      { status: 409 },
    );
  }

  /*
    RETRIEVED, THEN PERSISTED, BEFORE THE ESTIMATE OR THE CALL.

    Order matters twice over. `estimateStationUsd` below reads `prompt.length`
    — retrieving first means the estimate and the spend gate see the REAL size
    of the call about to be made, not the size it was before evidence was
    added. And the obligation-extraction call a few lines down has to receive
    the enriched text, or a document passage folded in here could never become
    an obligation quoting it verbatim.

    Written back to the ROW, not only held in this function's `prompt`
    variable — `api/chains/walk` reads `chain.prompt` fresh on every station,
    so a search result that lived only in memory here would never reach
    Interpret, Plan or any station after this request ends.
  */
  const originalPrompt = String(chain.prompt ?? "");
  /*
    MEASURED 2026-08-24, on a SECOND "read it" of the same chain: a re-read
    fetches `chain.prompt` fresh, and by then it already carries the FIRST
    read's own "Found in the project" block — six quoted passages, a few
    thousand characters, mixed English and Thai. Using that as the SEARCH
    QUERY means every re-read searches against Karant's own prior output
    rather than the request, growing the query and degrading the match every
    time. It also caused a real `search_chunks` statement timeout, not merely
    a worse answer.

    `searchBase` strips that block before it becomes either the query text or
    the character budget's basis. `appendRetrieved` already strips before
    writing, so using the stripped text here changes nothing about what gets
    stored — it only stops a stale block from being searched or counted
    against room for the next one.
  */
  const searchBase = stripRetrieved(originalPrompt);
  const retrieveCharBudget = 20000 - searchBase.length - 120; // 120: marker + fences
  const retrieval = await composeRetrievedBlock({
    supabase,
    projectIds: [chain.project_id as string],
    question: searchBase,
    coverageReady: Boolean(coverage?.ready),
    coverageReason: (coverage?.reason as string | null) ?? null,
    charBudget: Math.max(0, retrieveCharBudget),
  });
  const prompt = appendRetrieved(searchBase, retrieval.block);

  if (prompt !== originalPrompt) {
    const { data: promptUpdated, error: promptError } = await supabase
      .from("run_chains")
      .update({ prompt })
      .eq("id", chainId)
      /* Still planning, still this chain. A chain started between the read
         above and this write must not have its plan's foundation rewritten
         under it. */
      .eq("status", "planning")
      /* SELECTED BACK. A filtered UPDATE reports success with zero rows, not
         an error — the same class of bug 0051 exists to record, found three
         times in one afternoon by this project already. */
      .select("id");
    if (promptError) {
      return NextResponse.json(
        { error: `Could not save what was found: ${promptError.message}` }, { status: 500 });
    }
    if (!promptUpdated?.length) {
      return NextResponse.json(
        { error: "This chain started while the search was running. Nothing was saved." },
        { status: 409 },
      );
    }
  }

  const system = chainProposalSystem(
    WORKFLOW_TYPES.map((w) => ({ id: w.id, what: w.id })),
  );

  const estimate = estimateStationUsd(
    system.length + prompt.length, MAX_TOKENS, resolved.model.pricing);

  /*
    THE CHAIN'S OWN CEILING FIRST. §7 gives every chain a budget, and station 0
    is inside it — a proposal is the chain's first expense, not something
    outside its accounting. Checked here rather than only in the walk, because
    the walk never sees a chain that dies before it starts.

    0074 MOVED THIS ABOVE THE ORG GATE. The org gate now WRITES a reservation,
    and a reservation taken for a call the chain budget then refuses is
    headroom held for work that will never happen — it expires, so the harm is
    bounded, but the cheapest refusal should come first. The per-run and
    per-chain fuses bound one run; only the org cap bounds the tenant.
  */
  const spent = Number(chain.spend_usd ?? 0);
  const budget = Number(chain.budget_usd ?? 0);
  if (spent + estimate > budget) {
    return NextResponse.json(
      {
        error: "This proposal would exceed the chain's own budget.",
        estimatedUsd: estimate, spentUsd: spent, budgetUsd: budget,
      },
      { status: 402 },
    );
  }

  /*
    0074: authorise against the SAME key the ledger row will carry, so pressing
    the button twice on one chain reuses the reservation instead of taking a
    second one.
  */
  const proposeKey = usageKey(chainId, "station_0_propose");
  const auth = await spendAuthorize({
    client: supabase,
    orgId: chain.org_id as string,
    kind: "generation",
    estimatedUsd: estimate,
    idempotencyKey: proposeKey,
    projectId: chain.project_id as string,
  });
  if (!auth.ok && auth.kind === "unavailable") {
    return NextResponse.json(
      { error: `The spend ceiling could not be read: ${auth.message}` }, { status: 500 });
  }
  if (!auth.ok) {
    return NextResponse.json(
      {
        error: `Refused by the spend ceiling: ${auth.reason}`,
        estimatedUsd: estimate, headroomUsd: Number(auth.headroom ?? 0),
      },
      { status: 402 },
    );
  }

  /* --------------------------------------------------------------- the call */
  /* karant:measure -- temporary, see the block below the call. */
  const measureStartedAt = Date.now();
  const call = await callModel({
    modelId: resolved.model.id,
    system,
    maxTokens: MAX_TOKENS,
    effort,
    messages: [{ role: "user", content: prompt }],
    authorizationId: auth.authorizationId,
  });
  if (!call.ok) {
    return NextResponse.json({ error: `The proposal failed: ${call.error}` }, { status: 502 });
  }
  /*
    ------------------------------------------------------------------------
    TEMPORARY MEASUREMENT INSTRUMENT -- CHAINS.md section 10, row 1.
    Added 2026-08-22. REMOVE once the number is recorded in the document.
    Find it with:  grep -rn "karant:measure" src/
    ------------------------------------------------------------------------

    Section 10 asks for "one Execute station: wall clock, TOKENS OUT, USD", and
    tokens out is the one this product cannot answer. `usage_ledger.units` is
    `inputTokens + outputTokens` -- a sum -- and `runs.tokens_out` is a column
    NOTHING WRITES: it appears only in database.types.ts and reads 0 on every
    run in the database, including one that spent $0.45.

    So the split exists here, in memory, for the length of this function, and is
    then discarded. This prints it rather than guessing from the sum.

    A `console.log` and not a ledger row on purpose: the ledger is the billing
    record and its shape is 0010/0066's, not a scratchpad for a measurement
    somebody is taking this week.
  */
  console.log(
    "[karant:measure] " + "station=0 chain=" + chainId +
    " model=" + call.model +
    " in=" + call.inputTokens +
    " out=" + call.outputTokens +
    " usd=" + (call.vendorCostUsd ?? 0) +
    " ms=" + (Date.now() - measureStartedAt),
  );


  /*
    METERED BEFORE ANYTHING IS PARSED.

    The money is gone whether or not the JSON comes back readable, and a row that
    is only written on the happy path makes a malformed answer look free. No
    `runId` — no run exists yet, and none will if the person walks away — and no
    `functionId`, because 0066's CHECK is stations 1..11 and this is station 0.
    That is why the chain detail page renders per-station cost from run rows and
    this appears only in the chain's own total.
  */
  const usage = await recordUsage({
    client: supabase,
    orgId: chain.org_id as string,
    kind: "generation",
    vendor: call.provider,
    units: call.inputTokens + call.outputTokens,
    usd: call.vendorCostUsd ?? 0,
    /* One proposal per chain is billed once. Pressing the button twice on the
       same chain reuses this key and writes no second row — which is right: the
       second press replaces the first proposal rather than adding to it. */
    idempotencyKey: proposeKey,
    authorizationId: auth.authorizationId,
    projectId: chain.project_id as string,
    model: call.model,
  });
  if (!usage.ok) {
    return NextResponse.json({ error: `The meter failed: ${usage.message}` }, { status: 500 });
  }

  const charged = Number(call.vendorCostUsd ?? 0);
  if (charged > 0) {
    await supabase.from("run_chains")
      .update({ spend_usd: spent + charged }).eq("id", chainId);
  }

  /* -------------------------------------------------------------- validation */
  let parsed: {
    obligations?: ProposedObligation[];
    plan?: { line?: string; quote?: string }[];
    questions?: ProposedQuestion[];
  };
  try {
    const first = call.text.indexOf("{");
    const last = call.text.lastIndexOf("}");
    if (first < 0 || last <= first) throw new Error("no JSON object in the answer");
    parsed = JSON.parse(call.text.slice(first, last + 1));
  } catch (err) {
    /*
      REPORTED AS A FAILURE THAT COST MONEY, not as an empty proposal. A caller
      shown zero obligations cannot tell "the request states none" from "the
      answer was unreadable", and those are opposite facts.
    */
    return NextResponse.json(
      {
        error: `The model's answer was not readable JSON: ${err instanceof Error ? err.message : String(err)}`,
        chargedUsd: charged,
      },
      { status: 502 },
    );
  }

  const known = WORKFLOW_TYPES.map((w) => w.id);

  const obligations = validateObligations(parsed.obligations ?? [], prompt, known);
  const questions = validateQuestions(parsed.questions ?? [], prompt);

  /*
    THE PLAN IS FILTERED TO WHAT SURVIVES, and the refusals travel with it.

    `validatePlan` reports rather than throws, so a proposal with one bad line is
    returned with three good ones and a note about the fourth. A person editing
    it can then see what the model got wrong, which is more useful than an error
    and much more useful than a silently shortened plan.
  */
  const proposedPlan = (parsed.plan ?? [])
    .map((p) => ({ line: String(p?.line ?? ""), quote: String(p?.quote ?? "") }));
  /* The request comes from the ROW. A model's quote checked against a model's
     own output would confirm nothing -- the point is whether the words are in
     what the PERSON wrote. */
  const planProblems = validatePlan(proposedPlan, known, chain.prompt as string);

  const seen = new Set<string>();
  const keptPlan = proposedPlan.filter((p) => {
    if (!known.includes(p.line) || !p.quote.trim() || seen.has(p.line)) return false;
    seen.add(p.line);
    return true;
  });

  /* Knowable now rather than at the closing report: what the plan does not
     cover, and which lines nothing points at. §4.2. */
  const cover = coverObligations(obligations.obligations, keptPlan.map((p) => p.line));

  /* ------------------------------------------------------------------ stored */
  /*
    WRITTEN, NOT JUST RETURNED. A proposal that lives only in a response body is
    gone when the tab closes, and the obligations are what the closing report is
    built from. `status` stays `planning` — see the file header.
  */
  const { error: writeError } = await supabase
    .from("run_chains")
    .update({
      plan: keptPlan,
      plan_lines: keptPlan.map((p) => p.line),
      obligations: obligations.obligations,
      questions: questions.questions,
      /*
        0068. WRITTEN IN THE SAME UPDATE AS THE THREE ABOVE, so they cannot
        disagree — a `proposed_at` without obligations, or obligations without
        a `proposed_at`, would each be a state no reader could interpret.

        This is what lets the closing report tell "the request was read and
        states nothing quotable" from "nobody has read it". Both leave
        `obligations` as `[]`, and only one of them is a finding.
      */
      proposed_at: new Date().toISOString(),
    })
    .eq("id", chainId);
  if (writeError) {
    return NextResponse.json(
      { error: `The proposal could not be stored: ${writeError.message}`, chargedUsd: charged },
      { status: 500 },
    );
  }

  return NextResponse.json({
    chainId,
    /*
      THE UPDATED PROMPT, RETURNED. The form's textarea shows whatever `prompt`
      state it already holds — without this, the appended "Found in the
      project" block would exist in the database and never appear on screen,
      which fails the one thing that was actually asked for: seeing it in the
      "What do you want done?" panel.
    */
    prompt,
    retrieval: {
      chunkCount: retrieval.chunkCount,
      dense: retrieval.dense,
    },
    coverage: coverage
      ? {
          ready: coverage.ready, reason: coverage.reason,
          missingFiles: coverage.missing_files ?? [],
          docsEmbedded: coverage.docs_embedded, docsTotal: coverage.docs_total,
        }
      : null,
    obligations: obligations.obligations,
    /* The count is what tells somebody the model is inventing rather than
       reading. Never dropped in silence. */
    obligationsDropped: obligations.dropped,
    plan: keptPlan,
    planProblems,
    questions: questions.questions,
    questionsDropped: questions.dropped,
    unaddressed: cover.unaddressed,
    unclaimed: cover.unclaimed,
    model: call.model,
    chargedUsd: charged,
    /* What the vendor reported, so a ledger row can be reconciled. `charged: 0`
       against real tokens means the vendor published no price for this call —
       it does not mean the call was free. */
    tokens: call.inputTokens + call.outputTokens,
  });
}
