import "server-only";
import { createHash } from "node:crypto";
import { callModel } from "@/lib/ai/client";
import { signedRequest, presign } from "@/lib/r2/sign";
import { workflowOutputKey, toSafeStem } from "./key";
import { MEDIA_TYPES, ARCHIVE_MEDIA_TYPE, mediaTypeFor, substitute } from "./formats";
import { recordUsage, usageKey } from "@/lib/usage/ledger";
import { AI_DRAFT_BANNER } from "@/lib/ai/draft-banner";
import { runAssertions, requiredStringsFrom, allPassed, type Assertion } from "./assert";
import { GATES } from "./config";
import { buildZip, type ZipFile } from "./zip";

/**
 * What opening each gate actually does.
 *
 * ---------------------------------------------------------------------------
 * ONE PRESS, ONE STAGE, ONE REQUEST
 * ---------------------------------------------------------------------------
 *
 * `prompt/FACTORY.md` §5: advancement is user-triggered. There is no cron and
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
      assertions?: Assertion[];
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
async function putArtifact(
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
async function putBytes(key: string, body: Uint8Array): Promise<void> {
  const url = presign({ method: "PUT", key });
  const res = await fetch(url, { method: "PUT", body: body as BodyInit });
  if (!res.ok) {
    throw new Error(`Storage refused the archive: ${res.status} ${(await res.text()).slice(0, 160)}`);
  }
}

async function generate(input: {
  orgId: string;
  projectId: string;
  runId: string;
  stage: number;
  modelId: string;
  system: string;
  user: string;
  maxTokens: number;
}): Promise<{ ok: true; text: string; usd: number } | { ok: false; message: string }> {
  const result = await callModel({
    modelId: input.modelId,
    system: input.system,
    messages: [{ role: "user", content: input.user }],
    maxTokens: input.maxTokens,
    temperature: 0,
  });

  if (!result.ok) return { ok: false, message: result.error };

  /*
    Metered before the text is used. If the ledger write fails the work is still
    done and still billable upstream — recording it is the only way the org's
    cap can ever be right, so it must not be conditional on what happens next.
  */
  const usd = result.vendorCostUsd ?? 0;
  await recordUsage({
    orgId: input.orgId,
    projectId: input.projectId,
    runId: input.runId,
    kind: "generation",
    vendor: result.provider,
    model: result.model,
    units: result.inputTokens + result.outputTokens,
    usd,
    idempotencyKey: usageKey(input.runId, `stage.${input.stage}`),
  });

  return { ok: true, text: result.text, usd };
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
        NO MODEL CALL, deliberately. This stage says what "validated" will MEAN
        before any money is spent on producing something — the checks are
        derived from the person's own words, so a reader can see the bar before
        they clear it. Asking a model to describe its own plan here would cost
        money to produce a paragraph nobody can check.
      */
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
        `## What Validate cannot check`, ``,
        `Karant cannot run this file, run a test suite, or confirm that anything`,
        `it asserts is true. It checks what the file *contains*.`,
        ``, AI_DRAFT_BANNER,
      ].join("\n");

      const put = await putArtifact(orgId, runId, "plan.md", plan);
      return { ok: true, usd: 0, artifact: { filename: "plan.md", mediaType: MEDIA_TYPES[".md"], ...put } };
    }

    /* --------------------------------------------------- 4. Build --------- */
    case 4: {
      const gen = await generate({
        orgId, projectId, runId, stage, modelId,
        system: SYSTEM,
        maxTokens: 4000,
        user: [
          `Produce the document described below. Output ONLY its contents.`,
          `The file will be saved as ${brief.filename}.`,
          required.length
            ? `It must contain, verbatim: ${required.map((r) => JSON.stringify(r)).join(", ")}`
            : `No exact wording was quoted, so use your judgement.`,
          "",
          resolvedPrompt,
        ].join("\n"),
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

      const readme = [
        `# ${stem}`, ``,
        AI_DRAFT_BANNER, ``,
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
        `This was not run, not tested, and not reviewed by a person before it was`,
        `written. Karant has no execution environment: it cannot run code, run a`,
        `test suite, build, or deploy. Every check in the report is about what the`,
        `file CONTAINS, never about whether what it says is correct.`,
        ``, `Run \`${runId}\`.`,
      ].join("\n");

      const report = [
        `# Validation report`, ``,
        AI_DRAFT_BANNER, ``,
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
        ...(input.latest ? [{ path: `output/${brief.filename}`, content: input.latest.text }] : []),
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
export { mediaTypeFor, substitute } from "./formats";
