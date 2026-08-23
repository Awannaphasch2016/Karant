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

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * One reading of one request. Generous against §4's worked example, which is
 * four obligations, four lines and three questions — and deliberately not more,
 * because `maxTokens` is the ONLY exact term in the cost estimate and every
 * token of headroom is money the pre-flight has to reserve.
 */
const MAX_TOKENS = 4000;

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
  try {
    const body = await request.json();
    if (typeof body?.chainId === "string") chainId = body.chainId.trim();
    if (typeof body?.modelId === "string") modelId = body.modelId;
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

  const prompt = String(chain.prompt ?? "");
  const system = chainProposalSystem(
    WORKFLOW_TYPES.map((w) => ({ id: w.id, what: w.id })),
  );

  const estimate = estimateStationUsd(
    system.length + prompt.length, MAX_TOKENS, resolved.model.pricing);

  const { data: gate, error: gateError } = await supabase.rpc("spend_gate", {
    p_org_id: chain.org_id as string,
    p_kind: "generation",
    p_estimated_usd: estimate,
    p_project_id: chain.project_id as string,
  });
  if (gateError) {
    return NextResponse.json(
      { error: `The spend ceiling could not be read: ${gateError.message}` }, { status: 500 });
  }
  const verdict = gate?.[0];
  if (!verdict?.allowed) {
    return NextResponse.json(
      {
        error: `Refused by the spend ceiling: ${verdict?.reason ?? "refused"}`,
        estimatedUsd: estimate, headroomUsd: Number(verdict?.headroom ?? 0),
      },
      { status: 402 },
    );
  }

  /*
    THE CHAIN'S OWN CEILING TOO. §7 gives every chain a budget, and station 0 is
    inside it — a proposal is the chain's first expense, not something outside
    its accounting. Checked here rather than only in the walk, because the walk
    never sees a chain that dies before it starts.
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

  /* --------------------------------------------------------------- the call */
  /* karant:measure -- temporary, see the block below the call. */
  const measureStartedAt = Date.now();
  const call = await callModel({
    modelId: resolved.model.id,
    system,
    maxTokens: MAX_TOKENS,
    messages: [{ role: "user", content: prompt }],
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
    orgId: chain.org_id as string,
    kind: "generation",
    vendor: call.provider,
    units: call.inputTokens + call.outputTokens,
    usd: call.vendorCostUsd ?? 0,
    /* One proposal per chain is billed once. Pressing the button twice on the
       same chain reuses this key and writes no second row — which is right: the
       second press replaces the first proposal rather than adding to it. */
    idempotencyKey: usageKey(chainId, "station_0_propose"),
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
