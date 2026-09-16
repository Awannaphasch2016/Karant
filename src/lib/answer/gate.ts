import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The coverage gate, and the three states an answer may be in.
 *
 * ---------------------------------------------------------------------------
 * THIS RUNS BEFORE RETRIEVAL, AND THAT ORDER IS THE PRODUCT
 * ---------------------------------------------------------------------------
 *
 * A system that searches first and checks second will always find a reason to
 * answer: something always comes back, and a plausible passage is indistinguishable
 * from a relevant one once it is in the context window. Asking "do we hold what
 * would answer this?" only means anything while the answer can still be no.
 *
 * ---------------------------------------------------------------------------
 * NEVER BRANCH ON `ready`. IT IS NOT THE GATE.
 * ---------------------------------------------------------------------------
 *
 * `ready` is `check_coverage()`'s `critical_total = 0 or critical_embedded =
 * critical_total`, which is TRUE when no commercial document exists at all —
 * including a brand-new empty project. Measured on a real project holding zero
 * documents: `ready = true, reason = 'no_documents'`.
 *
 *   | reason                             | ready | a commercial question |
 *   |------------------------------------|-------|-----------------------|
 *   | ok                                 | true  | proceeds              |
 *   | no_documents                       | TRUE  | REFUSES               |
 *   | no_commercial_documents_uploaded   | TRUE  | REFUSES               |
 *   | commercial_documents_not_ready     | false | refuses               |
 *
 * Two of the three refusing states report `ready = true`. An answer path that
 * branches on the boolean answers commercial questions about a project holding
 * nothing, which is precisely *"reporting absence of a clause as absence of an
 * obligation"* — the worst output this product can produce.
 *
 * ---------------------------------------------------------------------------
 * `allowed` IS NOT `ready`, AND TREATING THEM AS ONE WAS A BUG — RULED 2026-09-15
 * ---------------------------------------------------------------------------
 *
 * This header used to say "NEVER ON `allowed`" beside "NEVER ON `ready`", and
 * the S5 record in SPRINTS.md tabulated `allowed = true` for `no_documents` —
 * which `coverage_gate()` has never returned. That column was `ready`. The
 * defence against `ready` swept `allowed` in with it, and `classify()` refused
 * EVERY question on a project holding no contract, SOW, TOR or cost sheet,
 * while 0017 had decided the opposite for questions that need none, written a
 * message for it, and the MCP server was honouring it. Issue #18: a project
 * holding notes answered nothing, not even questions about the notes.
 *
 * Raised 2026-08-06 and 2026-08-31 (`docs/record/issue-18-diagnosis.md` §8.1)
 * and answered on the third raise, 2026-09-15: **0017 is the intended
 * behaviour.** PHASE-1 §8 says "refuse COMMERCIAL questions anyway" for that
 * reason, and 0017 encodes exactly that. So the policy is `GATE_POLICY` below —
 * decided by `reason` AND by whether the question needs a commercial document,
 * because `allowed` is the answer to that second question and `ready` is not.
 *
 * `npm run gate-checks` holds three things together and fails when they drift:
 * this table, the `allowed` the latest `coverage_gate()` definition computes
 * (read statically, and live when `DIRECT_URL` is set, with BOTH values of
 * `p_needs_commercial` — the old live probe only ever passed `true`, the one
 * half where the layers agreed), and the interface copy that describes it.
 *
 * An unknown reason still REFUSES rather than proceeding. A new reason added to
 * the SQL fails closed here until someone decides what it means.
 */

/** Exactly the shape `coverage_gate(uuid, boolean)` returns. */
export type CoverageRow = {
  allowed: boolean;
  reason: string;
  message: string | null;
  missing_files: string[] | null;
  absent_doc_types: string[] | null;
  docs_total: number;
  docs_embedded: number;
  critical_total: number;
  critical_embedded: number;
};

export type Verdict =
  /**
   * The corpus may be searched. Whether it ANSWERS is decided after retrieval.
   * `reason` is not always `ok`: a question needing no commercial document
   * proceeds on `no_commercial_documents_uploaded`, and the answer path reads
   * that to stop a Silent result claiming "nothing is missing".
   */
  | { state: "proceed"; reason: string }
  /**
   * What would answer was never uploaded. The most important refusal in the
   * product, and the one that must name a file.
   */
  | { state: "absent"; reason: string; sentence: string; missingFiles: string[] }
  /**
   * The documents are here and not yet searchable. Not the same claim as
   * "absent" — nothing is missing, so telling a user to go and find a file
   * would send them looking for something they already gave us.
   */
  | { state: "pending"; reason: string; sentence: string; missingFiles: string[] };

/**
 * Refusal prose is ENGLISH. Filenames inside it stay verbatim Thai.
 *
 * PHASE-1 §6.0: the interface is English, the corpus is Thai. A translated
 * filename is useless — the user has to match it against what is on their own
 * disk, and `สัญญาจ้างทำของ.pdf` is what they will see there. Rendering it as
 * "Hire of Work Contract" makes the one actionable thing in the sentence
 * unactionable.
 */
function nameList(files: string[]): string {
  if (!files.length) return "";
  if (files.length === 1) return files[0];
  if (files.length === 2) return `${files[0]} and ${files[1]}`;
  return `${files.slice(0, -1).join(", ")} and ${files[files.length - 1]}`;
}

export type GateState = Verdict["state"];

/**
 * THE POLICY. One row per reason `coverage_gate()` returns, one column per kind
 * of question — and nothing else in this file decides whether a question may
 * proceed.
 *
 * `commercial` means the question router named a document type it rests on
 * (`requiredDocTypesFor`, 0034 — whose triggers may only name commercial
 * types). The two rows that differ from their neighbours are the ones that were
 * ever in dispute:
 *
 *   - `no_commercial_documents_uploaded` — nothing that could answer a contract
 *     question was ever uploaded, so a commercial question is ABSENT. A
 *     question resting on none of those documents PROCEEDS: the notes, test
 *     cases and minutes that ARE here may answer it, or be silent on it
 *   - `commercial_documents_not_ready` — EVERY question waits. The router is a
 *     vocabulary, and a question it does not recognise can still rest on the
 *     contract that is sitting in the queue; answered now, it would come back
 *     "silent — nothing is missing" while the answer is on the shelf
 *
 * 0017 computes `allowed` from the same two inputs. Change a cell and
 * `npm run gate-checks` fails until the SQL agrees and the copy pinned there
 * (`waitingHelp.*`, `workspace.q.*`) has been re-read.
 */
export const GATE_POLICY = {
  ok:                               { commercial: "proceed", nonCommercial: "proceed" },
  no_documents:                     { commercial: "absent",  nonCommercial: "absent" },
  no_commercial_documents_uploaded: { commercial: "absent",  nonCommercial: "proceed" },
  commercial_documents_not_ready:   { commercial: "pending", nonCommercial: "pending" },
} as const satisfies Record<string, { commercial: GateState; nonCommercial: GateState }>;

type GateReason = keyof typeof GATE_POLICY;
const isGateReason = (r: string): r is GateReason => Object.hasOwn(GATE_POLICY, r);

/** A row of `doc_type_labels` (0031). `label_th` is null where no settled Thai term exists. */
export type DocTypeLabel = { doc_type: string; label_en: string; label_th: string | null };

/**
 * Name a document type as the client would.
 *
 * English label, with the Thai name in parentheses where one exists — never the
 * bare key. `contract` is what the column stores; "Contract (สัญญาจ้างทำของ)" is
 * what the person reading the refusal has to go and look for.
 *
 * Both come from `doc_type_labels`, which is why they can be Thai at all: a
 * literal here would be a hard-coded label in `src/`, and real Thai reaches the
 * screen from the database.
 */
function nameType(key: string, labels: readonly DocTypeLabel[]): string {
  const l = labels.find((x) => x.doc_type === key);
  if (!l) return key;
  return l.label_th ? `${l.label_en} (${l.label_th})` : l.label_en;
}

export function classify(
  row: CoverageRow,
  opts: {
    /**
     * Does THIS question need a contract, SOW, TOR or cost sheet? The value
     * passed to `coverage_gate(p_needs_commercial)` for the same row.
     *
     * Required, with no default, for the reason 0017 gave its parameter: there
     * is no default that is safe for both halves. The gate cannot be consulted
     * without answering it.
     */
    needsCommercial: boolean;
    requiredDocTypes?: readonly string[];
    labels?: readonly DocTypeLabel[];
  },
): Verdict {
  const reason = row.reason ?? "unknown";
  const missing = (row.missing_files ?? []).filter(Boolean);
  const absentTypes = (row.absent_doc_types ?? []).filter(Boolean);
  const labels = opts.labels ?? [];

  /*
    A REQUIRED TYPE THAT WAS NEVER UPLOADED OVERRIDES `reason === 'ok'`, AND
    THAT ORDER IS THE WHOLE POINT.

    `reason` answers "is this project's commercial set indexed?". It does NOT
    answer "do we hold the document this particular question needs". Measured on
    the buoy project after its TOR embedded: `reason = 'ok'` while
    `absent_doc_types = {contract, cost_sheet, sow}`.

    So a question about penalties would sail past the gate, retrieve the TOR,
    find no penalty clause, and report SILENCE — "the documents do not address
    it". They do not address it because the contract is not here. Reporting the
    absence of a clause as the absence of an obligation is the worst output this
    product can produce, and this branch is the difference.
  */
  const required = opts.requiredDocTypes ?? [];
  const missingRequired = required.filter((t) => absentTypes.includes(t));
  if (missingRequired.length) {
    const named = missingRequired.map((t) => nameType(t, labels));
    return {
      state: "absent",
      reason: "required_doc_type_absent",
      sentence:
        "I cannot answer this from the documents in this project, and the reason is not that they are silent on it. " +
        `Answering it would need ${nameList(named)}, which has not been uploaded.`,
      missingFiles: [],
    };
  }

  /*
    FAIL CLOSED. An unrecognised reason is a reason nobody has decided about, and
    the safe default for "we do not know whether we hold the answer" is to say
    so rather than to search anyway and sound confident.
  */
  if (!isGateReason(reason)) {
    return {
      state: "pending",
      reason,
      sentence:
        `I cannot answer this: the coverage check returned a state this version does not recognise (${reason}). ` +
        "Refusing rather than guessing.",
      missingFiles: missing,
    };
  }

  const rule = GATE_POLICY[reason];
  const state = opts.needsCommercial ? rule.commercial : rule.nonCommercial;

  if (state === "proceed") {
    /*
      THE DATABASE MAY STILL SAY NO, AND THEN IT IS NO.

      `allowed` is 0017's answer to the same two inputs. gate-checks proves the
      two agree; this is the runtime half, for a deployment whose database
      carries a migration this build has not seen, or a caller that asked the
      gate one question and classified another. Disagreement refuses in the
      direction that cannot report absence as silence.
    */
    if (row.allowed !== true) {
      return {
        state: "pending",
        reason: "gate_disagrees",
        sentence:
          `I cannot answer this: the coverage check refused a question this version would have searched (${reason}). ` +
          "Refusing rather than guessing.",
        missingFiles: missing,
      };
    }
    return { state: "proceed", reason };
  }

  if (state === "absent") {
    const named = missing.length
      ? ` The document that would answer this has not been uploaded: ${nameList(missing)}.`
      : reason === "no_documents"
        ? " This project holds no documents at all."
        : " No commercially critical document has been uploaded for this project.";
    return {
      state: "absent",
      reason,
      sentence:
        "I cannot answer this from the documents in this project, and the reason is not that they are silent on it." +
        named,
      missingFiles: missing,
    };
  }

  /*
    PENDING. Two sentences, because they are two different claims.

    A commercial question is held because the documents that would answer it
    are still indexing. A question needing none of them is held because the
    corpus is incomplete — and saying "the documents that would answer it" to
    that person would claim knowledge of what answers their question that the
    router does not have.
  */
  const files = missing.length ? `: ${nameList(missing)}.` : ".";
  return {
    state: "pending",
    reason,
    sentence: opts.needsCommercial
      ? "I cannot answer this yet. The documents that would answer it are in this project but are still being indexed" +
        files + " Nothing is missing — this will resolve on its own."
      : "I cannot answer this yet. Commercial documents in this project are still being indexed" + files +
        " Every question waits for them, so that an answer cannot quietly leave them out." +
        " Nothing is missing — this will resolve on its own.",
    missingFiles: missing,
  };
}

/**
 * Ask the database, then classify.
 *
 * `needsCommercial` comes from the question router: a question about penalties,
 * payment or liability needs the contract, and a question about test coverage
 * does not. Passing `true` for everything would refuse ordinary questions on
 * projects that hold no contract; passing `false` for everything is the failure
 * this gate exists to prevent.
 */
export async function assessCoverage(args: {
  supabase: SupabaseClient;
  projectId: string;
  needsCommercial: boolean;
  /**
   * Document types this particular question would have to rest on. A question
   * about penalties needs a contract; one about test coverage does not.
   *
   * Empty means "no type in particular", which is not the same as "any will
   * do": it simply skips the required-type check and leaves the project-level
   * reasons to decide.
   */
  requiredDocTypes?: readonly string[];
}): Promise<{ verdict: Verdict; row: CoverageRow | null; error?: string }> {
  const { supabase, projectId, needsCommercial, requiredDocTypes } = args;

  const { data, error } = await supabase.rpc("coverage_gate", {
    p_project_id: projectId,
    p_needs_commercial: needsCommercial,
  });

  if (error) {
    /*
      A gate that cannot be reached must refuse. "Fail open" here means answering
      a commercial question with no idea whether the contract is in the corpus.
    */
    return {
      verdict: {
        state: "pending",
        reason: "gate_unavailable",
        sentence:
          "I cannot answer this: the coverage check could not be reached, so I do not know whether this project holds the documents that would answer it. Refusing rather than guessing.",
        missingFiles: [],
      },
      row: null,
      error: error.message,
    };
  }

  /*
    Labels fetched only when a required type could actually be missing. The
    common case asks the gate one question and gets `ok`; a second round trip
    for names nobody will read is a cost paid on every answer.
  */
  let labels: DocTypeLabel[] = [];
  if (requiredDocTypes?.length) {
    const { data: rows } = await supabase
      .from("doc_type_labels")
      .select("doc_type, label_en, label_th")
      .in("doc_type", requiredDocTypes as string[]);
    labels = (rows ?? []) as DocTypeLabel[];
  }

  const row = (data?.[0] ?? null) as CoverageRow | null;
  if (!row) {
    return {
      verdict: {
        state: "pending",
        reason: "gate_empty",
        sentence:
          "I cannot answer this: the coverage check returned nothing for this project. Refusing rather than guessing.",
        missingFiles: [],
      },
      row: null,
    };
  }

  return { verdict: classify(row, { needsCommercial, requiredDocTypes, labels }), row };
}
