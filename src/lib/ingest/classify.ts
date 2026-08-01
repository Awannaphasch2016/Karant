import { nfc } from "./normalise.ts";

/**
 * `classifyDocument()` — S3 step 1. Free, and before any paid call.
 *
 * ------------------------------------------------------------------------
 * THIS FUNCTION SETS A SECURITY LEVEL
 * ------------------------------------------------------------------------
 *
 * `doc_type` feeds `sensitivity_for_doc_type()` in 0003:
 *
 *   contract, cost_sheet -> 30   manager and above
 *   sow, tor             -> 20   senior and above
 *   everything else      ->  0   everyone
 *
 * and a trigger cascades that onto every chunk. So a misclassification is not a
 * tidiness problem, and the two directions are NOT symmetric:
 *
 *   a contract read as `unclassified` -> sensitivity 0 -> a junior reads the
 *                                        contract terms. A LEAK.
 *   a note read as `contract`         -> sensitivity 30 -> over-restricted.
 *                                        Annoying, and safe.
 *
 * Which is why, where the evidence is genuinely ambiguous between a commercial
 * type and a general one, this returns the COMMERCIAL type. Erring toward
 * restriction is the only direction whose failure mode is recoverable by asking
 * a manager, rather than by unringing a bell.
 *
 * It also matters that the status quo is the unsafe direction already: every
 * document today is `unclassified`, so every commercially sensitive file
 * uploaded so far is readable by everyone in the org.
 *
 * ------------------------------------------------------------------------
 * WHAT IT WILL NOT DO
 * ------------------------------------------------------------------------
 *
 * It never overwrites a `doc_type` a human has already set. `classify()` is
 * only consulted while the value is still `unclassified`, so a manager who
 * corrects a label keeps that correction through every re-extraction.
 *
 * It uses NO model. PHASE-1 §7 step 5: "Classify — free, and before any paid
 * call." A model here would spend money to decide whether to spend money.
 */

/** The subset of `documents.doc_type` this classifier will assign. */
export type DocType =
  | "sow" | "contract" | "tor" | "cost_sheet"
  | "project_plan" | "risk_register" | "meeting_record" | "change_request"
  | "test_case" | "test_report" | "uat" | "uat_report"
  | "user_manual" | "operation_guide" | "srs" | "software_design"
  | "traceability" | "delivery_doc" | "closure" | "sla"
  | "source_code" | "email" | "note" | "image"
  | "unclassified";

export type Classification = {
  docType: DocType;
  /** Which rules fired, in order. Shown to a human correcting a label. */
  signals: string[];
  /** True when the evidence was ambiguous and the safer label was chosen. */
  erredRestrictive: boolean;
  isBlankTemplate: boolean;
  isFragment: boolean;
  fragmentNote: string | null;
};

/*
  ---------------------------------------------------------------------------
  THE VOCABULARY, THAI AND ENGLISH
  ---------------------------------------------------------------------------

  A Thai government delivery names its documents in Thai and its annexes in
  English, routinely in the same project, so both are needed. These are the
  terms that actually appear on the measured corpora; the Thai is written as
  literals because this file is matched AGAINST content, and a codepoint escape
  here would be unreadable to whoever has to extend the list.

  guard-allow:no-thai-in-ui — corpus vocabulary, never rendered as a label.
*/
/**
 * A word boundary that treats `_` and `-` as separators.
 *
 * `\\b` does NOT: underscore is a word character in JavaScript regex, so
 * `/\\btor\\b/` never matches `TOR_final_v3.pdf` — which is precisely the
 * filename shape this corpus uses. Measured: that exact name classified as
 * `unclassified`, meaning a TOR would have been left at sensitivity 0 and
 * invisible to the coverage gate.
 *
 * Only used for ACRONYMS, where a bare substring match would be far too eager
 * — `sow` inside "software", `sla` inside "translation".
 */
const acronym = (s: string) => new RegExp(`(?:^|[^a-z0-9])${s}(?:[^a-z0-9]|$)`, "i");

const RULES: { type: DocType; label: string; patterns: RegExp[] }[] = [
  // --- commercially critical, checked FIRST so they win a tie --------------
  {
    type: "contract", label: "contract",
    patterns: [/\bcontract\b/i, /\bagreement\b/i, acronym("mou"), /สัญญา/, /ข้อตกลง/, /บันทึกความเข้าใจ/],  // guard-allow:no-thai-in-ui
  },
  {
    type: "cost_sheet", label: "cost sheet",
    patterns: [/\bcost[\s_-]?sheet\b/i, acronym("boq"), /\bbill of quantit/i, /\bquotation\b/i,
               /\bprice\b/i, /ใบเสนอราคา/, /ราคากลาง/, /ราคา/, /ค่าใช้จ่าย/, /งบประมาณ/],  // guard-allow:no-thai-in-ui
  },
  {
    type: "tor", label: "TOR",
    patterns: [acronym("tor"), /\bterms of reference\b/i, /ข้อกำหนดและขอบเขต/, /ข้อกำหนดของงาน/, /ทีโออาร์/],  // guard-allow:no-thai-in-ui
  },
  {
    type: "sow", label: "SOW",
    patterns: [acronym("sow"), /\bstatement of work\b/i, /\bscope of work\b/i, /ขอบเขตของงาน/, /ขอบเขตงาน/],  // guard-allow:no-thai-in-ui
  },

  // --- ISO/IEC 29110 work products and the rest ---------------------------
  { type: "project_plan", label: "project plan", patterns: [/\bproject[\s_-]?plan\b/i, /\bwork[\s_-]?plan\b/i, /แผนงาน/, /แผนโครงการ/] },  // guard-allow:no-thai-in-ui
  { type: "risk_register", label: "risk register", patterns: [/\brisk[\s_-]?register\b/i, /ทะเบียนความเสี่ยง/, /ความเสี่ยง/] },  // guard-allow:no-thai-in-ui
  { type: "meeting_record", label: "meeting record", patterns: [/\bminutes\b/i, /\bmeeting\b/i, /รายงานการประชุม/, /บันทึกการประชุม/] },  // guard-allow:no-thai-in-ui
  { type: "change_request", label: "change request", patterns: [/\bchange[\s_-]?request\b/i, /\bCR-\d/i, /คำขอเปลี่ยนแปลง/] },  // guard-allow:no-thai-in-ui
  { type: "traceability", label: "traceability matrix", patterns: [/\btraceabilit/i, acronym("rtm"), /สอบทาน/] },  // guard-allow:no-thai-in-ui
  { type: "test_case", label: "test cases", patterns: [/\btest[\s_-]?case/i, /กรณีทดสอบ/] },  // guard-allow:no-thai-in-ui
  { type: "test_report", label: "test report", patterns: [/\btest[\s_-]?report/i, /\btest[\s_-]?result/i, /ผลการทดสอบ/] },  // guard-allow:no-thai-in-ui
  { type: "uat_report", label: "UAT report", patterns: [/\buat[\s_-]?report/i, /ผลการทดสอบการยอมรับ/] },  // guard-allow:no-thai-in-ui
  { type: "uat", label: "UAT", patterns: [acronym("uat"), /การทดสอบการยอมรับ/] },  // guard-allow:no-thai-in-ui
  { type: "srs", label: "requirements", patterns: [acronym("srs"), /requirement[\s_-]?spec/i, /ข้อกำหนดความต้องการ/] },  // guard-allow:no-thai-in-ui
  { type: "software_design", label: "design", patterns: [/\bdesign[\s_-]?document/i, acronym("sdd"), /เอกสารออกแบบ/] },  // guard-allow:no-thai-in-ui
  { type: "user_manual", label: "user manual", patterns: [/\buser[\s_-]?manual\b/i, /\buser[\s_-]?guide\b/i, /คู่มือการใช้งาน/, /คู่มือผู้ใช้/] },  // guard-allow:no-thai-in-ui
  { type: "operation_guide", label: "operation guide", patterns: [/\boperation[\s_-]?guide/i, /\badmin[\s_-]?guide/i, /คู่มือการปฏิบัติงาน/] },  // guard-allow:no-thai-in-ui
  { type: "delivery_doc", label: "delivery document", patterns: [/\bdelivery\b/i, /\bhandover\b/i, /ส่งมอบ/] },  // guard-allow:no-thai-in-ui
  { type: "closure", label: "closure", patterns: [/\bclosure\b/i, /\bproject[\s_-]?clos/i, /ปิดโครงการ/] },  // guard-allow:no-thai-in-ui
  { type: "sla", label: "SLA", patterns: [acronym("sla"), /service[\s_-]?level[\s_-]?agreement/i, /ระดับการให้บริการ/] },  // guard-allow:no-thai-in-ui
];

/** Types whose misclassification leaks rather than merely annoys. */
const COMMERCIAL: DocType[] = ["contract", "cost_sheet", "tor", "sow"];

export type ClassifyInput = {
  filename: string;
  /** From `sniff()`. */
  kind: string;
  /** Extracted text; the first few thousand characters are enough. */
  text: string;
  pageCount?: number | null;
  /** Extracted characters ÷ pages. Low on a form, high on prose. */
  hasTextLayer?: boolean | null;
};

/** Runs of fill-in markers: `______`, `......`, `………` — a form waiting for a pen. */
const FILL_IN = /[_.…]{4,}/g;

/**
 * A blank template is a form nobody filled in.
 *
 * It is worth detecting because it is INDISTINGUISHABLE from a real document by
 * every other measure: it has the right title, the right headings and the right
 * doc_type, and it will happily be retrieved and cited as though it stated
 * something. What it states is where to write.
 *
 * The signal is the ratio of fill-in runs to actual content. A blank TOR
 * template is mostly labels and underscores; a completed one is mostly prose.
 */
export function looksLikeBlankTemplate(text: string): boolean {
  const chars = Array.from(text).length;
  if (chars < 40) return false;                  // too little to judge

  const fills = text.match(FILL_IN) ?? [];
  if (fills.length < 3) return false;

  const fillChars = fills.reduce((n, f) => n + f.length, 0);
  // A tenth of the document being fill-in markers is not a document.
  return fillChars / chars > 0.1;
}

/*
  Fragment detection is FILENAME-ONLY, and deliberately so.

  A fragment is a partial file — pages 1–20 of a 60-page TOR, "part 2 of 3".
  Content-based detection would mean deciding that a document "starts
  mid-sentence", which on Thai — where sentences are unspaced and a clause can
  legitimately open a page — produces false positives on perfectly whole files.
  A false fragment flag makes a good document look untrustworthy in a citation,
  which is worse than missing a real one.

  So: only patterns a human deliberately typed.
*/
const FRAGMENT_PATTERNS: { re: RegExp; note: string }[] = [
  { re: /\bpart[\s_-]?(\d+)\b/i, note: "the filename says this is one part of a larger document" },
  { re: /\bp(?:ages?)?[\s_-]?(\d+)\s*[-–]\s*(\d+)\b/i, note: "the filename names a page range" },
  { re: /\((\d+)\s*of\s*(\d+)\)/i, note: "the filename says which of how many" },
  { re: /ตอนที่\s*\d+/, note: "the filename says which section this is" },   // guard-allow:no-thai-in-ui
  { re: /\bส่วนที่\s*\d+/, note: "the filename says which part this is" },    // guard-allow:no-thai-in-ui
];

/**
 * Decide what a document IS, from its name and its text.
 *
 * Filename is weighted above content, because a Thai government delivery names
 * its files deliberately — `SOW-DMCR-MOU.docx`, `19.WP-SE-Traceabilities-01` —
 * while content matches can fire on a passing mention. A contract that merely
 * MENTIONS a cost sheet is still a contract.
 */
export function classifyDocument(input: ClassifyInput): Classification {
  const name = nfc(input.filename);
  // Content matching is capped: a mention on page 90 is not what this file is.
  const head = nfc(input.text).slice(0, 4000);
  const signals: string[] = [];

  const nameHits: DocType[] = [];
  const textHits: DocType[] = [];

  for (const rule of RULES) {
    if (rule.patterns.some((p) => p.test(name))) {
      nameHits.push(rule.type);
      signals.push(`filename looks like a ${rule.label}`);
    } else if (rule.patterns.some((p) => p.test(head))) {
      textHits.push(rule.type);
      signals.push(`content mentions ${rule.label}`);
    }
  }

  let docType: DocType = "unclassified";
  let erredRestrictive = false;

  if (nameHits.length) {
    /*
      More than one rule fired on the filename — `TOR-contract-annex.docx` is a
      real shape. Prefer the commercially critical one, because that is the
      label whose sensitivity is higher and whose error is recoverable.
    */
    const commercial = nameHits.find((t) => COMMERCIAL.includes(t));
    docType = commercial ?? nameHits[0];
    if (commercial && nameHits.length > 1) {
      erredRestrictive = true;
      signals.push(`several types matched; chose ${commercial} because restricting is the safer error`);
    }
  } else if (textHits.length) {
    const commercial = textHits.find((t) => COMMERCIAL.includes(t));
    docType = commercial ?? textHits[0];
    if (commercial) {
      erredRestrictive = true;
      signals.push(`no filename signal; content suggests ${commercial}, and the safer error is to restrict`);
    }
  }

  // Structural fallbacks, only where nothing else fired.
  if (docType === "unclassified") {
    if (input.kind === "email") { docType = "email"; signals.push("RFC 5322 headers"); }
    else if (input.kind === "image") { docType = "image"; signals.push("image bytes"); }
    else if (input.kind === "text" && /\.(ts|tsx|js|jsx|mjs|py|java|cs|go|rs|sh|sql)$/i.test(name)) {
      docType = "source_code";
      signals.push("source file extension");
    }
  }

  const fragment = FRAGMENT_PATTERNS.find((f) => f.re.test(name));

  return {
    docType,
    signals,
    erredRestrictive,
    isBlankTemplate: looksLikeBlankTemplate(input.text),
    isFragment: Boolean(fragment),
    fragmentNote: fragment?.note ?? null,
  };
}
