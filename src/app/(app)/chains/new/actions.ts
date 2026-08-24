"use server";

/**
 * Starting a chain, in two acts that a person separates.
 *
 * prompt/CHAINS.md §4.6: station 0 is *one station with ONE human stop*, not
 * five. `createChain` opens the station; `startChain` is what the person does at
 * the stop. Everything between them — the coverage gate, the proposal, the
 * plan, the stop count — happens against a chain that exists and is `planning`,
 * which is what makes the proposal storable and the cost attributable.
 *
 * -----------------------------------------------------------------------------
 * EVERY EXPORT IS ASYNC, AND THAT IS NOT STYLE
 * -----------------------------------------------------------------------------
 *
 * CLAUDE.md: *"Every export from a `"use server"` module must be an async
 * function. A `const` array exported beside the actions builds nothing … and
 * `tsc` has nothing to say about it, so `npm run typecheck` passes and
 * `npm run build` fails."* Any shared constant belongs in a plain module.
 *
 * -----------------------------------------------------------------------------
 * THESE RETURN. THEY DO NOT THROW
 * -----------------------------------------------------------------------------
 *
 * CLAUDE.md again: *"A throw inside a server action is a crash page, not a
 * message."* Everything a person can act on comes back as `{ ok: false, message }`
 * and is rendered beside the button they pressed.
 */
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { WORKFLOW_TYPES } from "@/lib/factory/v2-model";
import { validatePlan, MAX_PLAN_LINES } from "@/lib/factory/chain-plan";
import { isSafeFolderName } from "@/lib/factory/key";

export type ActionResult =
  /*
    THE SLUG TRAVELS WITH THE ID.

    CHAINS.md §14 makes every chain live at `/factory/[orgSlug]/chains/[id]`,
    and the form cannot work the slug out for itself: it lists projects across
    every org the person can see, so which org a chain lands in is only decided
    once the project is chosen — and `karant_whoami` returns no slug at all.
    Returning it here is what lets the caller navigate to the canonical address
    instead of bouncing off the legacy redirect.
  */
  | { ok: true; chainId: string; orgSlug: string | null }
  | { ok: false; message: string };

/**
 * Open station 0 on a request somebody typed.
 *
 * The chain is created `planning` with NO plan. That is deliberate: a row with
 * a plan already in it is a row somebody could start without reading, and §4.3's
 * whole point is that the human confirmation is a real reading.
 */
export async function createChain(input: {
  projectId: string;
  prompt: string;
  /**
   * What the chain's output is called. OPTIONAL, and NULL is a real answer.
   *
   * 0073 mirrors 0058: the fallback is derived where a file is written, never
   * frozen here, because "a derived value frozen at INSERT cannot be told apart
   * from a chosen one".
   */
  outputName?: string;
}): Promise<ActionResult> {
  const t = await getT();
  try {
    const supabase = await createClient();

    const prompt = input.prompt.trim();
    if (!prompt) return { ok: false, message: t("chainsNew.error.promptEmpty") };
    /* 0065's CHECK is 1..20000. Refused here as well as there, because a
       constraint violation surfaces as a Postgres error string and this is a
       sentence beside the box. */
    if (prompt.length > 20000) {
      return { ok: false, message: t("chainsNew.error.promptTooLong", { max: 20000 }) };
    }
    if (!input.projectId) return { ok: false, message: t("chainsNew.error.noProject") };

    /*
      VALIDATED, NEVER REPAIRED. CLAUDE.md: sanitise what is DERIVED, validate
      what was TYPED. A person at a keyboard can be told which character to
      remove; silently renaming their folder means they find out from the file.
      `isSafeFolderName` is the SAME predicate `/factory-v2` uses, so the two
      screens cannot disagree about what a legal name is.
    */
    const outputName = (input.outputName ?? "").trim();
    if (outputName && !isSafeFolderName(outputName)) {
      return { ok: false, message: t("chainsNew.error.badOutputName") };
    }

    /*
      `client_id` IS NOT ASKED FOR. It is read from the project, because a chain
      whose client disagrees with its project is a row 0065's composite foreign
      key would refuse anyway — and asking a person to pick a client that the
      project already determines is a way to collect a wrong answer.
    */
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("id, org_id, client_id, orgs(slug)")
      .eq("id", input.projectId)
      .maybeSingle();
    if (projectError) return { ok: false, message: projectError.message };
    if (!project) return { ok: false, message: t("chainsNew.error.noProject") };

    const { data: whoami } = await supabase.rpc("karant_whoami");
    const me = whoami?.[0];
    if (!me) return { ok: false, message: t("chainsNew.error.noOrg") };

    const { data: created, error } = await supabase
      .from("run_chains")
      .insert({
        org_id: project.org_id as string,
        client_id: project.client_id as string,
        project_id: project.id as string,
        prompt,
        output_name: outputName || null,
        /* `created_by` is in 0065's INSERT policy WITH CHECK, so it is not
           optional — a row without it is refused rather than defaulted. */
        created_by: me.user_id as string,
      })
      .select("id")
      .single();

    /*
      THE ERROR IS CHECKED. PostgREST reports a write RLS refused as a SUCCESS
      affecting zero rows for a DELETE and raises for an INSERT — CLAUDE.md
      records three cases found in one afternoon where the difference was the
      whole bug. Here `.single()` on a refused insert gives an error, and a
      clearance below 20 is the likely reason.
    */
    if (error) return { ok: false, message: t("chainsNew.error.notCreated", { error: error.message }) };
    if (!created) return { ok: false, message: t("chainsNew.error.notCreated", { error: "no row" }) };

    return {
      ok: true,
      chainId: created.id as string,
      orgSlug: (project.orgs as { slug?: string } | null)?.slug ?? null,
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Re-edit the request while the chain is still PLANNING.
 *
 * Until 2026-08-22 the request was frozen the instant the chain ROW existed --
 * and `readIt` creates that row, so the words became immutable at exactly the
 * moment station 0 raised its questions ABOUT those words. Section 4.4 asks a
 * person to clarify; the form then gave them nowhere to write the answer.
 *
 * ONLY `prompt`, and ONLY while `planning`. After a chain starts, every
 * obligation on it was quoted verbatim from these words and `chain-plan.ts`
 * refuses a line that cannot quote the request -- so editing a running chain's
 * request does not adjust it, it STRANDS its traces.
 *
 * `run_chains` carries a table-level UPDATE grant, and RLS CANNOT RESTRICT
 * COLUMNS -- 0072's whole argument. So what keeps `status`, `position` and
 * `spend_usd` out of reach here is that this action names one column. That is a
 * property of this function, not a property of the policy, and a second writer
 * added later gets none of it for free.
 */
export async function updateChainPrompt(input: {
  chainId: string;
  prompt: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const t = await getT();
  try {
    const supabase = await createClient();

    const prompt = input.prompt.trim();
    if (!prompt) return { ok: false, message: t("chainsNew.error.promptEmpty") };
    if (prompt.length > 20000) {
      return { ok: false, message: t("chainsNew.error.promptTooLong", { max: 20000 }) };
    }

    const { data: chain, error: readError } = await supabase
      .from("run_chains").select("id, status").eq("id", input.chainId).maybeSingle();
    if (readError) return { ok: false, message: readError.message };
    if (!chain) return { ok: false, message: t("chainsNew.error.noChain") };
    if (chain.status !== "planning") {
      return { ok: false, message: t("chainsNew.error.alreadyStarted", { status: chain.status as string }) };
    }

    const { data: updated, error } = await supabase
      .from("run_chains")
      .update({ prompt })
      .eq("id", input.chainId)
      /*
        THE STATUS IS RE-ASSERTED IN THE WRITE, not only read above. Between the
        read and the update somebody may have pressed start, and a request
        rewritten under a chain that has begun walking is the exact thing the
        guard exists to prevent.
      */
      .eq("status", "planning")
      /* SELECTED BACK, because an UPDATE that RLS refused returns success with
         ZERO ROWS -- the shape that let `workflow_artifacts` report deletions it
         never made. Absence of an error is not evidence of a write. */
      .select("id");

    if (error) return { ok: false, message: t("chainsNew.error.promptNotSaved", { error: error.message }) };
    if (!updated || updated.length === 0) {
      return { ok: false, message: t("chainsNew.error.alreadyStarted", { status: chain.status as string }) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Save the plan a person settled on, and let the chain run.
 *
 * This is the ONE human stop. Everything before it is reversible and free to
 * redo; after it, `api/chains/walk` starts spending.
 */
export async function startChain(input: {
  chainId: string;
  /**
   * Line plus the words that justify it. §4.3 — a line with neither is refused.
   *
   * `model` is OPTIONAL and is a REQUEST, not a command. `api/chains/walk` reads
   * it back out of the stored plan and hands it to `runStation`, which passes it
   * through `resolveModel` — so an id the catalogue does not know falls back to
   * the org's `ai_settings` rather than failing the line. `validatePlan` ignores
   * the field, and `run_chains.plan` is unconstrained jsonb, which is why this
   * needed no migration.
   */
  /**
   * `effort` is the same shape of REQUEST as `model`, riding the same
   * unconstrained jsonb for the same reason: `client.ts`'s `Effort` type is
   * the only place "high"/"max" mean anything, and an unrecognised value here
   * is simply never set by `api/chains/walk`'s reader.
   */
  plan: { line: string; quote: string; model?: string | null; effort?: "high" | "max" | null }[];
  /**
   * WHAT WAS TYPED, RIGHT NOW — not what was typed the moment the chain row
   * was created.
   *
   * MEASURED 2026-08-24: `createChain` writes `output_name` exactly once, and
   * the field's own input then goes `disabled={Boolean(chainId)}` the instant
   * that row exists — which `readIt()` triggers before most people have
   * decided on a name at all. A person who names their output AFTER their
   * first read had nowhere for that name to go: the field was locked, and
   * every generated artifact fell back to the derived "chain". Nothing
   * between planning and Start ever reads `output_name` — it only matters to
   * files written after a line finishes — so capturing it exactly once, HERE,
   * at Start, is sufficient. The field itself no longer locks; see the form.
   */
  outputName?: string;
}): Promise<ActionResult> {
  const t = await getT();
  try {
    const supabase = await createClient();
    const known = WORKFLOW_TYPES.map((w) => w.id);

    const outputName = (input.outputName ?? "").trim();
    if (outputName && !isSafeFolderName(outputName)) {
      return { ok: false, message: t("chainsNew.error.badOutputName") };
    }

    /*
      VALIDATED HERE TOO, not only in the free route.

      `api/chains/plan` runs `validatePlan` and nothing forces a caller through
      it. A rule enforced only on the path somebody happens to take is not
      enforced — the same reason the coverage gate runs in both chain routes.
    */
    /*
      THE CHAIN IS READ FIRST NOW, because the plan cannot be validated without
      the request it claims to quote — and the request has to come from the ROW,
      never from the caller. A quote checked against a request the same caller
      supplied proves nothing about either.
    */
    const { data: chain, error: readError } = await supabase
      .from("run_chains").select("id, status, prompt").eq("id", input.chainId).maybeSingle();
    if (readError) return { ok: false, message: readError.message };
    if (!chain) return { ok: false, message: t("chainsNew.error.noChain") };
    if (chain.status !== "planning") {
      return { ok: false, message: t("chainsNew.error.alreadyStarted", { status: chain.status as string }) };
    }

    const problems = validatePlan(input.plan, known, chain.prompt as string);
    if (problems.length > 0) {
      return {
        ok: false,
        message: t("chainsNew.error.planRefused", {
          problems: problems.map((p) => ("line" in p ? `${p.kind}: ${p.line}` : p.kind)).join(" · "),
        }),
      };
    }
    if (input.plan.length > MAX_PLAN_LINES) {
      return { ok: false, message: t("chainsNew.error.planTooLong", { max: MAX_PLAN_LINES }) };
    }

    const { data: updated, error } = await supabase
      .from("run_chains")
      .update({
        plan: input.plan,
        plan_lines: input.plan.map((p) => p.line),
        status: "running",
        /* Written every Start, not merely when it changed. A person who typed
           nothing gets `null` here exactly as `createChain` would have given
           them — the derived fallback stays available, it is just no longer
           the ONLY thing reachable once a chain exists. */
        output_name: outputName || null,
      })
      .eq("id", input.chainId)
      /* SELECTED BACK, because an UPDATE that RLS refused returns success with
         zero rows and would otherwise read as a chain that started. */
      .select("id");
    if (error) return { ok: false, message: t("chainsNew.error.notStarted", { error: error.message }) };
    if (!updated || updated.length === 0) {
      return { ok: false, message: t("chainsNew.error.notStartedRefused") };
    }

    /* `startChain` is called with a chain that already exists, so the caller
       already has its slug from `createChain`. Nulled rather than re-queried. */
    return { ok: true, chainId: input.chainId, orgSlug: null };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}
