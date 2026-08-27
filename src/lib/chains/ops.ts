/**
 * Chain operations — the ONE DOOR module (docs/adr/0006-one-door.md).
 *
 * RE-LIFT, 2026-08-28: these bodies were born as thick `"use server"` actions
 * on develop_chain, which predates ADR-0006. The logic is theirs — comments
 * compressed, behaviour unchanged — moved here so a browser action and a
 * bearer route call the SAME functions. The actions are now thin wrappers;
 * the routes live under `src/app/api/v1/chains/`.
 *
 * Every function RETURNS rather than throws (a throw in a server action is a
 * crash page), checks every write's error AND row count (PostgREST reports a
 * refused write as a success affecting zero rows), and re-asserts status in
 * the WRITE, not only the read — between a read and an update somebody may
 * have pressed start.
 */
import type { Ctx } from "@/lib/api/ctx";
import { WORKFLOW_TYPES } from "@/lib/factory/v2-model";
import { validatePlan, MAX_PLAN_LINES } from "@/lib/factory/chain-plan";
import { isSafeFolderName } from "@/lib/factory/key";
import { REWORK_LAPS_CEILING } from "@/lib/factory/v2-loop";

export type ChainResult =
  | { ok: true; chainId: string; orgSlug: string | null }
  | { ok: false; message: string };
export type PlainResult = { ok: true } | { ok: false; message: string };
export type ReworkResult =
  | { ok: true; laps: number }
  | { ok: false; message: string };

const MAX_PROMPT = 20000;

/** Open station 0: the chain is created `planning` with NO plan — a row with a
    plan already in it is a row somebody could start without reading (§4.3). */
export async function createChain(ctx: Ctx, input: {
  projectId: string;
  prompt: string;
  outputName?: string;
}): Promise<ChainResult> {
  const { t, supabase } = ctx;
  try {
    const prompt = input.prompt.trim();
    if (!prompt) return { ok: false, message: t("chainsNew.error.promptEmpty") };
    if (prompt.length > MAX_PROMPT) {
      return { ok: false, message: t("chainsNew.error.promptTooLong", { max: MAX_PROMPT }) };
    }
    if (!input.projectId) return { ok: false, message: t("chainsNew.error.noProject") };

    /* VALIDATED, NEVER REPAIRED — the person typed it; same predicate as
       /factory-v2 so two screens cannot disagree about a legal name. */
    const outputName = (input.outputName ?? "").trim();
    if (outputName && !isSafeFolderName(outputName)) {
      return { ok: false, message: t("chainsNew.error.badOutputName") };
    }

    /* client_id is READ from the project, never asked for. */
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
        created_by: me.user_id as string,
      })
      .select("id")
      .single();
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

export async function updateChainPrompt(ctx: Ctx, input: {
  chainId: string;
  prompt: string;
}): Promise<PlainResult> {
  const { t, supabase } = ctx;
  try {
    const prompt = input.prompt.trim();
    if (!prompt) return { ok: false, message: t("chainsNew.error.promptEmpty") };
    if (prompt.length > MAX_PROMPT) {
      return { ok: false, message: t("chainsNew.error.promptTooLong", { max: MAX_PROMPT }) };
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
      .eq("status", "planning")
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

/** The person's act at station 0's one human stop. The plan is validated
    against the request FROM THE ROW — a quote checked against a request the
    same caller supplied proves nothing about either. */
export async function startChain(ctx: Ctx, input: {
  chainId: string;
  plan: { line: string; quote: string; model?: string | null; effort?: "high" | "max" | null }[];
  outputName?: string;
}): Promise<ChainResult> {
  const { t, supabase } = ctx;
  try {
    const known = WORKFLOW_TYPES.map((w) => w.id);

    const outputName = (input.outputName ?? "").trim();
    if (outputName && !isSafeFolderName(outputName)) {
      return { ok: false, message: t("chainsNew.error.badOutputName") };
    }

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
        output_name: outputName || null,
      })
      .eq("id", input.chainId)
      .eq("status", "planning")
      .select("id");
    if (error) return { ok: false, message: t("chainsNew.error.notStarted", { error: error.message }) };
    if (!updated || updated.length === 0) {
      return { ok: false, message: t("chainsNew.error.notStartedRefused") };
    }
    return { ok: true, chainId: input.chainId, orgSlug: null };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

/** Stop a chain wherever it stands. Best-effort on the live run — a chain can
    sit between lines with nothing currently running. */
export async function stopChain(ctx: Ctx, chainId: string): Promise<PlainResult> {
  const { t, supabase } = ctx;

  const { data, error } = await supabase
    .from("run_chains")
    .update({ status: "abandoned", ended_at: new Date().toISOString() })
    .eq("id", chainId)
    .in("status", ["planning", "running", "blocked"])
    .select("id");
  if (error) return { ok: false, message: t("chains.stop.failed", { error: error.message }) };
  if (!data?.length) return { ok: false, message: t("chains.stop.refused") };

  await supabase
    .from("runs")
    .update({ status: "abandoned", ended_at: new Date().toISOString() })
    .eq("chain_id", chainId)
    .in("status", ["queued", "running", "blocked_ask"]);

  ctx.revalidate("/chains");
  return { ok: true };
}

/** The org's rework-lap ceiling. The RPC raises with a message written for a
    person; it is carried through, not replaced — "you may not" and "that
    number is out of range" are different problems with different fixes. */
export async function setReworkLaps(ctx: Ctx, laps: number): Promise<ReworkResult> {
  const { t, supabase } = ctx;
  try {
    if (!Number.isInteger(laps) || laps < 0 || laps > REWORK_LAPS_CEILING) {
      return { ok: false, message: t("admin.rework.error.range", { max: REWORK_LAPS_CEILING }) };
    }
    const orgId = await ctx.getOrgId();
    if (!orgId) return { ok: false, message: t("admin.rework.error.noOrg") };

    const { data, error } = await supabase.rpc("set_rework_laps", {
      p_org_id: orgId,
      p_laps: laps,
    });
    if (error) return { ok: false, message: t("admin.rework.error.refused", { error: error.message }) };

    /* Report what LANDED, not what was asked. */
    const landed = Array.isArray(data) ? (data[0] as { rework_laps?: number } | undefined)?.rework_laps : (data as { rework_laps?: number } | null)?.rework_laps;
    return { ok: true, laps: Number(landed ?? laps) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}
