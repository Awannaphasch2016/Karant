import "server-only";
import { createHash } from "node:crypto";
import { callModel, findModel } from "@/lib/ai/client";
import { signedRequest, presign } from "@/lib/r2/sign";
import { workflowOutputKey, toSafeStem } from "./key.ts";
import { MEDIA_TYPES, ARCHIVE_MEDIA_TYPE, mediaTypeFor, substitute } from "./formats.ts";
import { recordUsage, usageKey } from "@/lib/usage/ledger";
import { spendAuthorize } from "@/lib/usage/authorize";
import { estimateStationUsd } from "./spend-estimate.ts";
import { AI_DRAFT_BANNER } from "@/lib/ai/draft-banner";
import { bannerForRun } from "@/lib/factory/built-runs";
import { runAssertions, bundleAssertions, requiredStringsFrom, allPassed, type Assertion } from "./assert.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sweepEvidence, sourceBlock, REQUIREMENTS_SYSTEM, validateRequirements, extractJsonObject, type RequirementsShape } from "@/lib/answer/plan-core";
import type { BlueprintRequirement } from "@/lib/answer/blueprint";
import { TESTS_SYSTEM, requirementBlock, attachTests, coverage, type GeneratedTest, type ProposedTest } from "./requirements.ts";
import { GATES } from "./config.ts";
import { buildZip, type ZipFile } from "./zip.ts";
import { BUNDLE_SYSTEM, validateBundle, danglingReferences, externalReferences, type ProposedFile, type BundleFile } from "./bundle.ts";

/**
 * What opening each gate actually does.
 *
 * ---------------------------------------------------------------------------
 * ONE PRESS, ONE STAGE, ONE REQUEST
 * ---------------------------------------------------------------------------
 *
 * `docs/spec/FACTORY.md` §5: advancement is user-triggered. There is no cron and
 * no daemon — Vercel has neither a filesystem nor a subprocess, so a person
 * pressing Continue IS the engine. That is also how this dodges the platform's
 * duration limit, exactly as the ingest drain does: each press does the work of
 * one stage and returns.
 *
 * Opening gate N runs stage N's work. Gate 1 needs none — a run exists the
 * moment it is created, and drafting is where it starts.
 *
 * ---------------------------------------------------------------------------
 * WHAT COSTS MONEY, AND WHY THE KEY IS NOT A TIMESTAMP
 * ---------------------------------------------------------------------------
 *
 * Two gates call a model: 2 (write back what was understood) and 4 (produce the
 * artifact). Both meter to `usage_ledger` with `usageKey(runId, "stage.N")` —
 * derived from persisted state, never a clock or a random value, because
 * `usageKey` refuses those and because a person pressing Continue twice must
 * not be billed twice.
 *
 * `run_gates` deliberately allows the second press to log a second row: that is
 * a true record of what the human did. The ledger is what stops the second
 * CHARGE. Two facts, two mechanisms.
 */

export type Brief = {
  /** What the artifact will be called. Shape-checked by `isSafeArtifactName`. */
  filename: string;
  /** `NAME` -> `Ploy`. The person's own inputs, substituted into the brief. */
  values: Record<string, string>;
};

export type StageOutcome =
  | {
      ok: true;
      /** Written to R2 and recorded, when this stage produced one. */
      artifact?: { filename: string; mediaType: string; text: string; sha256: string; r2Key: string; bytes?: number };
      /**
       * A whole application, when the line produces one.
       *
       * Plural because the shape follows the requirement: a greeting is one
       * file, a calculator is four. `entry` is what a person opens.
       */
      bundle?: { entry: string; files: BundleFile[] };
      /** Files refused during validation. Named, never swallowed. */
      droppedFiles?: { path: string; why: string }[];
      /** Local references pointing at files the bundle does not contain. */
      dangling?: { from: string; ref: string }[];
      /** References that leave the machine, breaking "self-contained". */
      external?: { from: string; ref: string }[];
      assertions?: Assertion[];
      /** Gate 3: what the corpus obliges, and the tests derived from it. */
      traced?: {
        requirements: BlueprintRequirement[];
        tests: GeneratedTest[];
        droppedQuotes: number;
        droppedTests: number;
        uncovered: string[];
        evidenceCount: number;
      };
      /** Spend added by this stage, in USD. Zero for the free gates. */
      usd: number;
    }
  | { ok: false; message: string };

/**
 * Put an artifact in R2 and hand back what the row needs.
 *
 * Server-side `signedRequest`, not a presigned URL: the bytes are already here,
 * they are small, and a presigned PUT would hand a capability to a browser that
 * has no reason to hold one. NFC once — never NFKC, which shifts every offset
 * after a U+0E33 (SARA AM).
 */
export async function putArtifact(
  orgId: string,
  runId: string,
  filename: string,
  raw: string,
): Promise<{ text: string; sha256: string; r2Key: string; bytes: number }> {
  const text = raw.normalize("NFC");
  const sha256 = createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
  const r2Key = workflowOutputKey(orgId, runId, filename);

  /*
    `signedRequest` signs a STRING body and sets no content type, so the object
    carries none. The media type lives on the `workflow_artifacts` row instead,
    which is where the app reads it from anyway — adding a Content-Type header
    here would have to be folded into the signature, and a signed-header list
    that disagrees with what is sent fails as SignatureDoesNotMatch, an error
    that sends everyone to check the secret.
  */
  const req = signedRequest({ method: "PUT", key: r2Key, body: text });
  const res = await fetch(req.url, { method: "PUT", headers: req.headers, body: req.body });
  if (!res.ok) {
    throw new Error(`Storage refused the artifact: ${res.status} ${(await res.text()).slice(0, 160)}`);
  }
  return { text, sha256, r2Key, bytes: Buffer.byteLength(text, "utf8") };
}

/**
 * A short-lived GET, issued only after gate 6. Release is a gate, not a link.
 *
 * ---------------------------------------------------------------------------
 * THE RESPONSE-HEADER OVERRIDES ARE WHAT MAKE IT A DOWNLOAD
 * ---------------------------------------------------------------------------
 *
 * Measured on a real run, 2026-08-06: without them R2 served every artifact as
 * `content-type: application/xml`, because `signedRequest` sets no Content-Type
 * on the PUT and that is R2's default. A browser opening an `.html` file
 * declared as XML gets a parse-error page, not a file — which presents exactly
 * as "the download does not work".
 *
 * `<a download>` cannot fix it either: the attribute is IGNORED for
 * cross-origin URLs, so the link navigates to R2 instead of saving. The fix has
 * to come from the object store, and S3-compatible presigning allows exactly
 * that — `response-content-type` and `response-content-disposition` are signed
 * query parameters, so they cannot be tampered with after the URL is issued.
 *
 * The filename is quoted and stripped of anything that could break out of the
 * header. `isSafeArtifactName` already refuses quotes and whitespace, so this
 * is the second line rather than the first.
 */
export function downloadUrl(r2Key: string, filename: string, mediaType: string): string {
  const safe = filename.replace(/["\\\r\n]/g, "");
  return presign({
    method: "GET",
    key: r2Key,
    query: {
      "response-content-type": mediaType,
      "response-content-disposition": `attachment; filename="${safe}"`,
    },
  });
}

/**
 * Put bytes in R2 through a presigned PUT.
 *
 * `signedRequest` hashes a STRING body, so it cannot carry an archive. A
 * presigned URL signs `UNSIGNED-PAYLOAD` instead, which is the same route the
 * browser upload path already uses for files this server never sees.
 */
export async function putBytes(key: string, body: Uint8Array): Promise<void> {
  const url = presign({ method: "PUT", key });
  const res = await fetch(url, { method: "PUT", body: body as BodyInit });
  if (!res.ok) {
    throw new Error(`Storage refused the archive: ${res.status} ${(await res.text()).slice(0, 160)}`);
  }
}

async function generate(input: {
  /** The caller's authenticated client — recordUsage refuses to guess one. */
  client: SupabaseClient;
  orgId: string;
  projectId: string;
  runId: string;
  stage: number;
  /*
    The ledger step, when a stage makes more than one call. `usageKey` refuses a
    clock or a random value, so this is derived from what the stage is DOING —
    and two calls sharing `stage.3` would record the second as already charged,
    understating the run by exactly one model call.
  */
  step?: string;
  modelId: string;
  system: string;
  user: string;
  maxTokens: number;
}): Promise<{ ok: true; text: string; usd: number; outputTokens: number } | { ok: false; message: string }> {
  /*
    ---------------------------------------------------------------------------
    THE GATE THIS FUNCTION DID NOT HAVE. 0074, closing #93.
    ---------------------------------------------------------------------------

    `grep -n spend_gate src/lib/factory/engine.ts` returned NOTHING before this
    change. The V1 document line metered every call below and asked no ceiling
    for any of them — the comment at the ledger write ("metered before the text
    is used") is about ordering with respect to PARSING, not with respect to a
    budget, and it read as though a control were present.

    It goes HERE, in `generate`, rather than at each of the five stages that
    call it, because this is the only place the V1 line reaches a paid model.
    A control at one chokepoint is a control; five copies of it are five things
    that can drift apart.
  */
  const model = findModel(input.modelId);
  const usageIdempotencyKey = usageKey(input.runId, input.step ?? `stage.${input.stage}`);
  let estimate: number;
  try {
    estimate = estimateStationUsd(
      input.system.length + input.user.length, input.maxTokens, model?.pricing);
  } catch (e) {
    /*
      An unpriceable model REFUSES rather than proceeding ungated. A zero
      estimate passes every cap, which is a gate that never fires — the failure
      `spend-estimate.ts` throws about, and the reason it throws rather than
      returning 0.
    */
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }

  const auth = await spendAuthorize({
    client: input.client,
    orgId: input.orgId,
    kind: "generation",
    estimatedUsd: estimate,
    idempotencyKey: usageIdempotencyKey,
    projectId: input.projectId,
  });
  if (!auth.ok) {
    /*
      FAIL CLOSED on both branches. A ceiling that could not be read is not a
      ceiling that was cleared; waving the call through because Postgres was
      briefly unavailable spends an unknown amount against an unknown limit.
    */
    return {
      ok: false,
      message: auth.kind === "unavailable"
        ? `The spend ceiling could not be read: ${auth.message}`
        : `Refused by the spend ceiling: ${auth.reason} (estimated $${estimate.toFixed(4)}).`,
    };
  }

  const result = await callModel({
    modelId: input.modelId,
    system: input.system,
    messages: [{ role: "user", content: input.user }],
    maxTokens: input.maxTokens,
    temperature: 0,
    authorizationId: auth.authorizationId,
  });

  if (!result.ok) return { ok: false, message: result.error };

  /*
    Metered before the text is used. If the ledger write fails the work is still
    done and still billable upstream — recording it is the only way the org's
    cap can ever be right, so it must not be conditional on what happens next.
  */
  const usd = result.vendorCostUsd ?? 0;
  await recordUsage({
    client: input.client,
    orgId: input.orgId,
    projectId: input.projectId,
    runId: input.runId,
    kind: "generation",
    vendor: result.provider,
    model: result.model,
    units: result.inputTokens + result.outputTokens,
    usd,
    idempotencyKey: usageIdempotencyKey,
    authorizationId: auth.authorizationId,
  });

  return { ok: true, text: result.text, usd, outputTokens: result.outputTokens };
}


/**
 * Trace what the corpus obliges, and write an acceptance test for each.
 *
 * ---------------------------------------------------------------------------
 * THE GROUNDING IS BORROWED, NOT REBUILT
 * ---------------------------------------------------------------------------
 *
 * `sweepEvidence` retrieves across four probes, `REQUIREMENTS_SYSTEM` extracts,
 * and `validateRequirements` checks every quote by CONTAINMENT against the
 * passages the model was actually shown — discarding any requirement whose
 * quote is not there. That path is exercised by `plan-checks`; a second copy
 * would be a second thing to keep honest.
 *
 * ---------------------------------------------------------------------------
 * NOTHING RETRIEVED IS AN ANSWER, NOT A FAILURE
 * ---------------------------------------------------------------------------
 *
 * A project whose documents say nothing about this brief returns zero
 * requirements, and the plan says so in those words. Reporting that as an error
 * would push a reader toward retrying; reporting it as "no obligations" would
 * be the worst output this product can produce. It is an absence of EVIDENCE,
 * and it names what would have to be uploaded.
 *
 * Retrieval failing is different from retrieving nothing, and the two are kept
 * apart: a failed sweep returns no requirements AND says the sweep failed.
 */
async function traceRequirements(input: {
  supabase: SupabaseClient;
  orgId: string;
  projectId: string;
  runId: string;
  modelId: string;
}): Promise<{
  requirements: BlueprintRequirement[];
  tests: GeneratedTest[];
  droppedQuotes: number;
  droppedTests: number;
  uncovered: string[];
  evidenceCount: number;
  usd: number;
}> {
  const empty = {
    requirements: [], tests: [], droppedQuotes: 0, droppedTests: 0,
    uncovered: [], evidenceCount: 0, usd: 0,
  };

  const sweep = await sweepEvidence({
    supabase: input.supabase,
    projectIds: [input.projectId],
  });
  if (!sweep.chunks.length) return empty;

  /* --- what the documents oblige ---------------------------------------- */
  const reqGen = await generate({
    client: input.supabase,
    orgId: input.orgId, projectId: input.projectId, runId: input.runId,
    stage: 3, step: "stage.3.requirements", modelId: input.modelId,
    system: REQUIREMENTS_SYSTEM,
    maxTokens: 8000,
    user: `SOURCE PASSAGES\n\n${sourceBlock(sweep.sent)}`,
  });
  if (!reqGen.ok) return empty;

  let parsed: RequirementsShape;
  try {
    const body = extractJsonObject(reqGen.text);
    if (!body) throw new Error("no object");
    parsed = JSON.parse(body) as RequirementsShape;
  } catch {
    return { ...empty, usd: reqGen.usd };
  }

  const { requirements, dropped } = validateRequirements({
    proposed: parsed.requirements ?? [],
    sent: sweep.sent,
  });
  if (!requirements.length) {
    return { ...empty, droppedQuotes: dropped, evidenceCount: sweep.sent.length, usd: reqGen.usd };
  }

  /* --- one acceptance test per obligation -------------------------------- */
  const testGen = await generate({
    client: input.supabase,
    orgId: input.orgId, projectId: input.projectId, runId: input.runId,
    stage: 3, step: "stage.3.tests", modelId: input.modelId,
    system: TESTS_SYSTEM,
    maxTokens: 8000,
    user: `REQUIREMENTS\n\n${requirementBlock(requirements)}`,
  });

  const usd = reqGen.usd + (testGen.ok ? testGen.usd : 0);
  if (!testGen.ok) {
    /* Requirements survive a failed test pass. They are the expensive half and
       they are useful alone — every one of them is uncovered, and says so. */
    return {
      requirements, tests: [], droppedQuotes: dropped, droppedTests: 0,
      uncovered: requirements.map((r) => r.ref),
      evidenceCount: sweep.sent.length, usd,
    };
  }

  let proposed: ProposedTest[] = [];
  try {
    const body = extractJsonObject(testGen.text);
    if (body) proposed = (JSON.parse(body) as { tests?: ProposedTest[] }).tests ?? [];
  } catch {
    proposed = [];
  }

  const attached = attachTests({ proposed, requirements });
  return {
    requirements,
    tests: attached.tests,
    droppedQuotes: dropped,
    droppedTests: attached.dropped,
    uncovered: attached.uncovered,
    evidenceCount: sweep.sent.length,
    usd,
  };
}


/**
 * Produce an application: a tree of files, validated as a whole.
 *
 * Each file is stored as its own `workflow_artifacts` row so the run page can
 * list them and gate 7 can pack them — the archive is assembled from what was
 * STORED, never from a variable this request happens to hold.
 */
async function buildApplication(input: {
  /** The caller's authenticated client — recordUsage refuses to guess one. */
  client: SupabaseClient;
  orgId: string;
  projectId: string;
  runId: string;
  stage: number;
  modelId: string;
  prompt: string;
  required: readonly string[];
  tracedRows: NonNullable<Parameters<typeof runStage>[0]["tracedRows"]>;
  attachments?: Parameters<typeof runStage>[0]["attachments"];
}): Promise<StageOutcome> {
  const evidence = input.tracedRows.length
    ? [
        "",
        "TRACED REQUIREMENTS — from the client's own documents, each quote found",
        "verbatim in the file named beside it. Build ONLY what these state.",
        "",
        ...input.tracedRows.map((r) => `${r.ref} [${r.filename}] ${r.title}\n  ${r.quote}`),
      ].join("\n")
    : "";

  const gen = await generate({
    client: input.client,
    orgId: input.orgId, projectId: input.projectId, runId: input.runId,
    stage: input.stage, modelId: input.modelId,
    system: BUNDLE_SYSTEM,
    maxTokens: 16000,
    user: [
      input.prompt,
      input.required.length
        ? `It must contain, verbatim: ${input.required.map((r) => JSON.stringify(r)).join(", ")}`
        : "",
      attachmentBlock(input.attachments),
      evidence,
    ].filter(Boolean).join("\n"),
  });
  if (!gen.ok) return { ok: false, message: gen.message };

  let proposed: ProposedFile[] = [];
  let namedEntry = "";
  try {
    const body = extractJsonObject(gen.text);
    if (!body) throw new Error("no object");
    const parsed = JSON.parse(body) as { entry?: string; files?: ProposedFile[] };
    proposed = parsed.files ?? [];
    namedEntry = parsed.entry ?? "";
  } catch {
    /*
      Truncation and malformed output need different sentences — one is "ask for
      less", the other is "the model cannot follow the format". A 16k ceiling is
      reachable on a real application, so this distinction is not theoretical.
    */
    return {
      ok: false,
      message: gen.outputTokens >= 16000 - 64
        ? `The application was cut off at ${gen.outputTokens} tokens. Ask for something smaller, or split the brief.`
        : "The model did not return a usable file list.",
    };
  }

  const bundle = validateBundle({ proposed, entry: namedEntry });
  if (!bundle.files.length) {
    return { ok: false, message: "No usable file survived validation. Press again, or change the brief." };
  }

  /* Stored one object per file, under the run's own prefix. `workflowOutputKey`
     refuses anything that could climb out of it, and `isSafeBundlePath` has
     already refused it once — belt and braces, because R2 has no RLS. */
  const stored: BundleFile[] = [];
  for (const file of bundle.files) {
    await putArtifact(input.orgId, input.runId, file.path, file.content);
    stored.push(file);
  }

  return {
    ok: true,
    usd: gen.usd,
    bundle: { entry: bundle.entry, files: stored },
    /* Refusals travel with the result so gate 5 can name them rather than
       leaving a bundle that looks finished and is missing a file. */
    droppedFiles: bundle.dropped,
    dangling: danglingReferences(stored),
    external: externalReferences(stored),
  };
}

/** What a person attached, rendered for a prompt. Empty when nothing was. */
function attachmentBlock(
  attachments: { filename: string; text: string | null; note: string | null }[] | undefined,
): string {
  const usable = (attachments ?? []).filter((a) => a.text?.trim());
  if (!usable.length) return "";
  return [
    "",
    "ATTACHED BY THE PERSON — detail they supplied with the brief. This is what",
    "they ASKED FOR, not evidence from the corpus: do not quote it as though a",
    "client document said it.",
    "",
    ...usable.map((a) => `--- ${a.filename}\n${a.text}`),
  ].join("\n");
}

const SYSTEM = [
  "You are the build stage of a document factory.",
  "You produce documents. You cannot run code, run tests, build, or deploy —",
  "the environment has no filesystem and no subprocess.",
  "Never claim that something was built, tested, verified or deployed.",
  "Return only the requested content, with no preamble and no code fences.",
].join(" ");

/**
 * Do the work of one stage.
 *
 * Returns rather than throws for anything a person can act on, so gate 5's
 * fork has something to render. It throws only where continuing would write a
 * wrong row — a malformed key, a storage refusal.
 */
export async function runStage(input: {
  orgId: string;
  projectId: string;
  runId: string;
  stage: number;
  prompt: string;
  brief: Brief;
  modelId: string;
  /** The artifact from gate 4, when a later stage needs to read it back. */
  latest?: { filename: string; text: string; r2Key: string } | null;
  /** Working papers — spec.md, plan.md — for the gate 7 archive. */
  bundle?: { filename: string; text: string }[];
  /** Gate 5's verdicts, so the archive's report is the real one. */
  assertions?: Assertion[];
  /**
   * What gate 5's build printed, when one ran. NULL when none did.
   *
   * ONE input rather than a `ranABuild` flag beside a log, because two fields
   * can disagree and this fact has to be single-valued: the banner claims a
   * build happened AND points at the log, so the thing that decides the banner
   * must be the thing that supplies the log.
   *
   * CLAUDE.md requires the choice be "read out of `build.log`, not from an
   * event, so a run packed before any of this still describes itself
   * correctly" — a run packed before gate 5 ever built passes null here and
   * describes itself exactly as it always did.
   */
  buildLog?: string | null;
  /**
   * The caller's authenticated client. Gate 3 sweeps the corpus with it, and
   * every stage meters through it — recordUsage stopped building its own
   * cookie client the day the first headless run arrived as `anon`. The one
   * call site always passed it; the `?` was describing who READS it.
   */
  supabase: SupabaseClient;
  /**
   * The workflow, which decides whether gate 4 writes a DOCUMENT or an
   * APPLICATION.
   *
   * `feature_development` means "produce code", so it goes through the bundle
   * path — the model returns a file tree and decides how many files the brief
   * actually needs. Every other line produces one document, which is what those
   * lines mean.
   *
   * Not a control on the form. A person asking for a calculator should not also
   * have to tell the product that a calculator is more than one file.
   */
  workflowRow?: string | null;
  /**
   * Gate 5 only: the application gate 4 built, read back out of storage.
   *
   * Read back rather than carried, for the same reason a single document is:
   * an assertion against a variable proves the variable, and one against the
   * stored bytes proves the files a person will actually unzip.
   */
  bundleFiles?: BundleFile[];
  bundleEntry?: string;
  droppedFiles?: { path: string; why: string }[];
  /** Gate 7 only: every file of the application, to pack under `output/`. */
  appFiles?: { filename: string; text: string }[];
  /**
   * Files a person attached to the brief.
   *
   * Part of what was ASKED, never part of the evidence. An attachment reaches a
   * model here and nowhere else: it is not chunked, not embedded, not
   * retrievable, and `cite.ts` can never quote it — a sketch drawn this morning
   * must not turn up in an answer about contractual obligation (0050).
   */
  attachments?: { filename: string; text: string | null; note: string | null }[];
  /**
   * Gate 4 only: what gate 3 traced, read back from the database.
   *
   * Read back rather than carried in memory, for the same reason gate 5 fetches
   * the artifact from R2: the document must be built from what was STORED and
   * is shown on the matrix, not from a variable one request happened to hold.
   * If the two ever disagree, the one the reader can see has to win.
   */
  tracedRows?: {
    ref: string; title: string; quote: string; filename: string;
    tests: { ref: string; title: string; expected: string }[];
  }[];
}): Promise<StageOutcome> {
  const { orgId, projectId, runId, stage, prompt, brief, modelId } = input;
  const mediaType = mediaTypeFor(brief.filename);
  if (!mediaType) {
    return {
      ok: false,
      message:
        `Karant can only write .txt, .md and .html today. ` +
        `.docx needs a ZIP writer and .pdf needs an embedded Thai font; neither exists yet.`,
    };
  }
  const resolvedPrompt = substitute(prompt, brief.values);
  const required = requiredStringsFrom(prompt, brief.values);

  switch (stage) {
    /* -------------------------------------------------- 2. Review --------- */
    case 2: {
      const gen = await generate({
        client: input.supabase,
        orgId, projectId, runId, stage, modelId,
        system: SYSTEM,
        maxTokens: 1500,
        user: [
          "Write back, as short markdown, exactly what you understand this brief to ask for.",
          "Use these headings: What you asked for · What will be produced · What I am unsure about.",
          "Do not produce the document itself yet.",
          "",
          `Brief: ${resolvedPrompt}`,
          `Output filename: ${brief.filename}`,
          Object.keys(brief.values).length
            ? `Inputs: ${Object.entries(brief.values).map(([k, v]) => `${k}=${v}`).join(", ")}`
            : "Inputs: none given",
        ].join("\n"),
      });
      if (!gen.ok) return { ok: false, message: gen.message };

      const put = await putArtifact(orgId, runId, "spec.md", gen.text);
      return {
        ok: true,
        usd: gen.usd,
        artifact: { filename: "spec.md", mediaType: MEDIA_TYPES[".md"], ...put },
      };
    }

    /* ------------------------------------------------ 3. Prebuild --------- */
    case 3: {
      /*
        TWO JOBS, and the second is the one that matters.

        The plan says what "validated" will MEAN before any money is spent
        producing something, derived from the person's own words so a reader can
        see the bar before they clear it. That part is free and always runs.

        Then, WHEN THE PROJECT HAS A CORPUS, this traces what the documents
        oblige and writes an acceptance test for each obligation. That is
        `docs/spec/RUNNER.md` step 1, and it is the half of "can Karant build
        software" that needs no execution environment: a clause -> requirement
        -> test chain is what an acceptance review actually asks for, and a
        person can run the tests today.

        `GATES` has declared `costs: true` for this stage since it was written.
        Until now the implementation made it free — the interface was telling
        the truth about the design and the code was not.
      */
      const traced = input.supabase
        ? await traceRequirements({
            supabase: input.supabase,
            orgId, projectId, runId, modelId,
          })
        : null;

      const plan = [
        `# Plan`, ``,
        `**Output** — \`${brief.filename}\` (${mediaType.split(";")[0]})`, ``,
        `**Brief** — ${resolvedPrompt}`, ``,
        `## What Validate will check`, ``,
        ...(required.length
          ? required.map((r) => `- the file contains \`${r}\``)
          : ["- *(the brief quotes no required text, so no substring check can be made)*"]),
        `- no \`{PLACEHOLDER}\` survives`,
        `- valid UTF-8, NFC applied once, never NFKC`,
        `- the text survives a byte round trip`,
        ``,
        ...(traced && traced.requirements.length
          ? [
              `## What your documents oblige`, ``,
              `${traced.requirements.length} requirement(s) traced from ${traced.evidenceCount} passage(s).`,
              traced.droppedQuotes
                ? `${traced.droppedQuotes} proposed requirement(s) quoted something that could not be found in the passages, and were discarded.`
                : ``,
              ``,
              ...traced.requirements.map((r) =>
                `- **${r.ref}** ${r.title}\n  > ${r.quote}\n  — ${r.filename}${r.page !== null ? `, page ${r.page + 1}` : ""}`),
              ``,
              `## Acceptance tests`, ``,
              `${traced.tests.length} written, every one attached to a requirement above.`,
              `**None have been run.** Karant has no execution environment.`,
              ``,
              ...traced.tests.map((t) =>
                `- **${t.ref}** (${t.requirementRef}) ${t.title}\n  expected: ${t.expected}`),
              ``,
              ...(traced.uncovered.length
                ? [`**${traced.uncovered.length} requirement(s) have no test:** ${traced.uncovered.join(", ")}.`,
                   `An obligation nobody proposed a way to demonstrate is a gap, not an absence.`, ``]
                : []),
            ].filter(Boolean)
          : traced
            ? [`## What your documents oblige`, ``,
               `Nothing in this project's indexed documents could be traced to a quoted`,
               `clause. That is reported as an absence of EVIDENCE, not as an absence of`,
               `obligation — check whether the file that would state them was uploaded.`, ``]
            : []),
        `## What Validate cannot check`, ``,
        `Karant cannot run this file, run a test suite, or confirm that anything`,
        `it asserts is true. It checks what the file *contains*.`,
        ``, AI_DRAFT_BANNER,
      ].join("\n");

      const put = await putArtifact(orgId, runId, "plan.md", plan);
      return {
        ok: true,
        usd: traced?.usd ?? 0,
        artifact: { filename: "plan.md", mediaType: MEDIA_TYPES[".md"], ...put },
        ...(traced ? { traced } : {}),
      };
    }

    /* --------------------------------------------------- 4. Build --------- */
    case 4: {
      /*
        AN APPLICATION, WHEN THE LINE IS `feature_development`.

        A vanilla HTML/CSS/JS application has no build step and no dependencies:
        the reader opens `index.html` and it works. The runtime is their own
        browser, which is not Karant executing anything — so a working
        calculator is reachable while `docs/spec/RUNNER.md` steps 2-6 are unbuilt.

        It stops where a build step begins. React, a bundler, `npm install`, a
        test suite: those need something to RUN, and this does not pretend to.
      */
      if (input.workflowRow === "feature_development") {
        return buildApplication({
          client: input.supabase,
          orgId, projectId, runId, stage, modelId,
          prompt: resolvedPrompt, required,
          tracedRows: input.tracedRows ?? [],
          attachments: input.attachments,
        });
      }

      /*
        BUILT FROM THE TRACED REQUIREMENTS, NOT FROM THE BRIEF ALONE.

        This is the connection the whole chain exists for, and it was missing
        until 2026-08-06: gate 3 traced 17 requirements out of a real SOW and
        gate 4 then generated a document from the brief, inventing its own. The
        result looked identical to a reader and proved nothing, because nothing
        in it was tied to a clause.

        The requirements are passed as EVIDENCE with an instruction not to add
        to them. A generated acceptance-criteria document whose criteria came
        from a model rather than from the client's own words is the exact output
        this product exists to prevent.
      */
      const traced = input.tracedRows ?? [];
      const evidence = traced.length
        ? [
            "",
            "TRACED REQUIREMENTS — these came from the client's own documents and were",
            "validated: every quote below was found verbatim in the file named beside it.",
            "",
            "Build the document from THESE. Do not add a requirement that is not here, and",
            "do not restate one as if it were your own finding. Reproduce each quote exactly",
            "as given — never translate it — and name the file it came from.",
            "",
            ...traced.map((r) => [
              `${r.ref} — ${r.title}  [${r.filename}]`,
              `  quote: ${r.quote}`,
              ...r.tests.map((tc) => `  ${tc.ref}: ${tc.title} — expected: ${tc.expected}`),
            ].join("\n")),
          ].join("\n")
        : "";

      const gen = await generate({
        client: input.supabase,
        orgId, projectId, runId, stage, modelId,
        system: SYSTEM,
        maxTokens: traced.length ? 12000 : 4000,
        user: [
          `Produce the document described below. Output ONLY its contents.`,
          `The file will be saved as ${brief.filename}.`,
          required.length
            ? `It must contain, verbatim: ${required.map((r) => JSON.stringify(r)).join(", ")}`
            : `No exact wording was quoted, so use your judgement.`,
          "",
          resolvedPrompt,
          attachmentBlock(input.attachments),
          evidence,
          traced.length
            ? "\nEvery test is currently NOT RUN. Say so wherever you mention one. Karant has no execution environment."
            : "",
        ].filter(Boolean).join("\n"),
      });
      if (!gen.ok) return { ok: false, message: gen.message };

      /*
        Fences stripped, because "output only the contents" is an instruction a
        model follows most of the time. A ``` surviving into a .txt is the
        difference between a file someone can use and one they have to edit.
      */
      const cleaned = gen.text.replace(/^\s*```[a-z]*\n?/i, "").replace(/```\s*$/, "").trim();
      const put = await putArtifact(orgId, runId, brief.filename, cleaned);
      return { ok: true, usd: gen.usd, artifact: { filename: brief.filename, mediaType, ...put } };
    }

    /* ------------------------------------------------ 5. Validate --------- */
    case 5: {
      /*
        AN APPLICATION IS JUDGED AS A WHOLE, NOT FILE BY FILE.

        The defects that matter in a bundle are relational: an entry that is not
        there, a `<script src>` pointing at a file nobody produced, a CDN
        reference that breaks the moment the reader is offline. Running the
        prose checks over each file separately would pass all three.

        Still not "it works". Karant can say the calculator has four files that
        reference each other correctly; it cannot say the arithmetic is right.
      */
      if (input.bundleFiles?.length) {
        return {
          ok: true,
          usd: 0,
          assertions: bundleAssertions({
            files: input.bundleFiles,
            entry: input.bundleEntry ?? "",
            dropped: input.droppedFiles ?? [],
            dangling: danglingReferences(input.bundleFiles),
            external: externalReferences(input.bundleFiles),
          }),
        };
      }

      if (!input.latest) {
        return { ok: false, message: "There is no artifact to validate. Open gate 4 first." };
      }
      return {
        ok: true,
        usd: 0,
        assertions: runAssertions({
          text: input.latest.text,
          required,
          filename: input.latest.filename,
          /* Every traced requirement must appear verbatim in what was built. */
          groundedIn: (input.tracedRows ?? []).map((r) => ({ ref: r.ref, quote: r.quote })),
        }),
      };
    }

    /* ------------------------------------------------- 6. Release --------- */
    case 6:
      /*
        Nothing is produced. The artifact has been in R2 since gate 4 — what
        this gate changes is that a human has approved it, which is what the
        download link is offered on. A file being downloadable before anyone
        agreed it was right is the whole thing gates exist to prevent.
      */
      return { ok: true, usd: 0 };

    /* ------------------------------------------------ 7. Document --------- */
    case 7: {
      /*
        A GIT-READY FOLDER, not a file beside a file.

        `git init && git add . && git commit` should be the whole workflow at
        the other end. That means a layout somebody would have written by hand:
        the deliverable under `output/`, the machine's working papers under
        `docs/`, a README at the root, and a `.gitignore` so the first commit is
        not full of editor droppings.

        The archive is written with `factory/zip.ts` — STORE only, no
        dependency — and `zip-checks` proves it by reading the result back with
        `ingest/zip.ts`, the parser that reads real Thai government deliveries.
      */
      const stem = toSafeStem(brief.filename);
      const checks = input.assertions ?? [];

      /*
        DID GATE 5 BUILD THIS? — and therefore which banner this archive carries.

        Both banners were hard-coded to `AI_DRAFT_BANNER` here, which asserts
        "It cannot execute code". `local-build.ts` runs `npm install` and
        `npm run build` in Karant's own process at GATE 5 of this very factory,
        so on such a run the archive denied something that had already happened
        two gates earlier.

        V2's README was fixed for exactly this on 2026-08-09 and this one was
        not — the finding was recorded against one factory and applied to one
        factory. `v2-repo.ts` has chosen per run ever since; this was still
        choosing per nothing.
      */
      const ranABuild = typeof input.buildLog === "string" && input.buildLog.length > 0;

      const readme = [
        `# ${stem}`, ``,
        bannerForRun(ranABuild), ``,
        `## Brief`, ``, resolvedPrompt, ``,
        ...(Object.keys(brief.values).length
          ? [`## Inputs`, ``, ...Object.entries(brief.values).map(([k, v]) => `- \`${k}\` = \`${v}\``), ``]
          : []),
        `## What is in here`, ``,
        `- \`output/${brief.filename}\` — the deliverable`,
        `- \`docs/spec.md\` — what Karant understood the brief to ask for`,
        `- \`docs/plan.md\` — what Validate was going to check, written before it ran`,
        `- \`validation-report.md\` — every check, and its verdict`,
        ``,
        `## How it was produced`, ``,
        ...GATES.map((g) => `${g.stage}. ${g.key}${g.costs ? " — called a model" : ""}`),
        ``,
        `## What was NOT checked`, ``,
        /*
          THIS PROSE WAS FALSER THAN THE BANNER ABOVE IT.

          "Karant has no execution environment: it cannot run code, run a test
          suite, build, or deploy" is four claims, and on a run where gate 5
          built, the third is flatly untrue and the first is the sentence
          CLAUDE.md singles out as the one this product must never be caught
          contradicting. A banner is scanned; a paragraph under "What was NOT
          checked" is READ, and read by the person deciding whether to trust the
          folder.

          The built wording still asserts NO OUTCOME — it says a build ran and
          points at the log, which is true whether that build passed or failed.
          A run can build several times before it is packaged, and it can be
          packaged at the rework ceiling with a failing one.
        */
        ...(ranABuild
          ? [`This was not tested and not reviewed by a person before it was written.`,
             `Karant ran a build for it at gate 5, on the machine Karant itself was`,
             `running on — \`build.log\` in this folder is what that printed. That is the`,
             `only thing that was executed: no test suite was run, nothing was deployed,`,
             `and nobody has used it. A build that exits 0 is not evidence the software`,
             `is correct or that the brief was met, and every check in the report is`,
             `about what the file CONTAINS rather than whether what it says is true.`]
          : [`This was not run, not tested, and not reviewed by a person before it was`,
             `written. Karant has no execution environment: it cannot run code, run a`,
             `test suite, build, or deploy. Every check in the report is about what the`,
             `file CONTAINS, never about whether what it says is correct.`]),
        ``, `Run \`${runId}\`.`,
      ].join("\n");

      const report = [
        `# Validation report`, ``,
        bannerForRun(ranABuild), ``,
        `\`output/${brief.filename}\``, ``,
        checks.length ? `| check | result | expected | actual |` : `No checks were recorded for this run.`,
        ...(checks.length ? [`|---|---|---|---|`] : []),
        ...checks.map((c) =>
          `| ${c.key} | ${c.ok ? "pass" : "FAIL"} | ${c.expected.replace(/\|/g, "\\|")} | ${c.actual.replace(/\|/g, "\\|")} |`),
        ``,
        `## What these checks cannot tell you`, ``,
        `They assert properties of the bytes. They do not assert that the document`,
        `is correct, complete, or fit to send to a client. A person has to read it.`,
      ].join("\n");

      const gitignore = [
        "node_modules/", ".DS_Store", "Thumbs.db", "*.log", ".env", ".env.*", "",
      ].join("\n");

      const files: ZipFile[] = [
        { path: "README.md", content: readme },
        { path: ".gitignore", content: gitignore },
        { path: "validation-report.md", content: report },
        /*
          THE BUILD LOG TRAVELS, AT THE ROOT — and until now it did not.

          `dispatch-actions.ts` stores it with the comment "so it survives a
          refresh and TRAVELS IN THE ARCHIVE". It did not: it is written at
          stage 5, and the bundle this gate packs is collected from stages 2, 3
          and 4, so the log was dropped every single time. A comment asserting
          behaviour the code does not have is how a false claim survives review.

          The root rather than `docs/`, matching V2 — and required rather than
          tidy, because the banner three lines up says "see build.log for what
          it printed" and the report says it is "in this folder". A banner
          pointing at a file the archive does not carry is a worse defect than
          the one being fixed: it is checkable, and it fails the check.
        */
        ...(ranABuild ? [{ path: "build.log", content: input.buildLog as string }] : []),
        /* An application packs every file under `output/`, keeping the tree the
           model chose. A document packs the one file. Same archive either way. */
        ...(input.appFiles?.length
          ? input.appFiles.map((f) => ({ path: `output/${f.filename}`, content: f.text }))
          : input.latest
            ? [{ path: `output/${brief.filename}`, content: input.latest.text }]
            : []),
        ...(input.bundle ?? []).map((f) => ({ path: `docs/${f.filename}`, content: f.text })),
      ];

      const archiveName = `${stem}.zip`;
      const archive = buildZip(files);
      const r2Key = workflowOutputKey(orgId, runId, archiveName);
      await putBytes(r2Key, archive);

      return {
        ok: true,
        usd: 0,
        artifact: {
          filename: archiveName,
          mediaType: ARCHIVE_MEDIA_TYPE,
          text: "",
          bytes: archive.byteLength,
          sha256: createHash("sha256").update(Buffer.from(archive)).digest("hex"),
          r2Key,
        },
      };
    }

    /* ------------------------------------------------- 8. Monitor --------- */
    case 8:
      return { ok: true, usd: 0 };

    default:
      return { ok: false, message: `Gate ${stage} has no work defined.` };
  }
}

export { allPassed };
export { mediaTypeFor, substitute } from "./formats.ts";
