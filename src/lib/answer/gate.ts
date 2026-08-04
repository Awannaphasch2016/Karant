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
 * BRANCH ON `reason === "ok"`. NEVER ON `ready`, NEVER ON `allowed`.
 * ---------------------------------------------------------------------------
 *
 * `ready` is `critical_total = 0 or critical_embedded = critical_total`, which
 * is TRUE when no commercial document exists at all — including a brand-new
 * empty project. Measured on a real project holding zero documents:
 * `ready = true, reason = 'no_documents'`.
 *
 *   | reason                             | ready | refuse? |
 *   |------------------------------------|-------|---------|
 *   | ok                                 | true  | no      |
 *   | no_documents                       | TRUE  | YES     |
 *   | no_commercial_documents_uploaded   | TRUE  | YES     |
 *   | commercial_documents_not_ready     | false | yes     |
 *
 * Two of the three refusing states report `ready = true`. An answer path that
 * branches on the boolean answers commercial questions about a project holding
 * nothing, which is precisely *"reporting absence of a clause as absence of an
 * obligation"* — the worst output this product can produce.
 *
 * `classify()` is therefore pure and exhaustive over `reason`, and an unknown
 * reason REFUSES rather than proceeding. A new reason added to the SQL should
 * fail closed here until someone decides what it means.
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
  /** The corpus may be searched. Whether it ANSWERS is decided after retrieval. */
  | { state: "proceed"; reason: "ok" }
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

const ABSENT_REASONS = new Set(["no_documents", "no_commercial_documents_uploaded"]);
const PENDING_REASONS = new Set(["commercial_documents_not_ready"]);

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
  opts: { requiredDocTypes?: readonly string[]; labels?: readonly DocTypeLabel[] } = {},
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

  if (reason === "ok") return { state: "proceed", reason: "ok" };

  if (ABSENT_REASONS.has(reason)) {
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

  if (PENDING_REASONS.has(reason)) {
    return {
      state: "pending",
      reason,
      sentence:
        "I cannot answer this yet. The documents that would answer it are in this project but are still being indexed" +
        (missing.length ? `: ${nameList(missing)}.` : ".") +
        " Nothing is missing — this will resolve on its own.",
      missingFiles: missing,
    };
  }

  /*
    FAIL CLOSED. An unrecognised reason is a reason nobody has decided about, and
    the safe default for "we do not know whether we hold the answer" is to say
    so rather than to search anyway and sound confident.
  */
  return {
    state: "pending",
    reason,
    sentence:
      `I cannot answer this: the coverage check returned a state this version does not recognise (${reason}). ` +
      "Refusing rather than guessing.",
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

  return { verdict: classify(row, { requiredDocTypes, labels }), row };
}
