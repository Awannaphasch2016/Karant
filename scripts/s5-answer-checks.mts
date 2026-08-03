import type { SupabaseClient } from "@supabase/supabase-js";
import { answerQuestion } from "../src/lib/answer/answer.ts";
import type { RetrievedChunk } from "../src/lib/answer/cite.ts";
import type { CallResult } from "../src/lib/ai/client.ts";

/**
 * The answer contract, end to end: gate -> retrieve -> generate -> validate.
 *
 * ---------------------------------------------------------------------------
 * THE ORDER IS WHAT THIS SUITE IS FOR
 * ---------------------------------------------------------------------------
 *
 * Any of these steps can produce a reasonable-looking answer on its own. What
 * makes the contract hold is that the gate refuses BEFORE anything is retrieved
 * and BEFORE a model is paid — so the model call and the retrieval are both
 * counted, and a refusal that still called them is a failure even if its prose
 * is perfect.
 *
 * No database and no vendor: `supabase.rpc` and `callModel` are both stubbed to
 * their real contracts. What is under test is the orchestration, which is the
 * part written today.
 */

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

// guard-allow:no-thai-in-ui — corpus fixture: the clause a real answer quotes
const THAI_CLAUSE = "ทุ่นต้องไม่เคลื่อนที่เกิน ๕๐๐ เมตร";
// guard-allow:no-thai-in-ui — the Thai name of a hire-of-work contract
const THAI_CONTRACT = "สัญญาจ้างทำของ";

const chunk = (over: Partial<RetrievedChunk> = {}): RetrievedChunk => ({
  id: "c1", document_id: "d1", filename: "TOR.pdf",
  text: `Section 4.2 ${THAI_CLAUSE} from the installed position.`,
  citable: true, anchor_kind: "pdf_text", page_index: 2, ...over,
});

/** A stubbed database that answers `coverage_gate` and `doc_type_labels`. */
function db(gate: Record<string, unknown>) {
  return {
    rpc: async () => ({ data: [gate], error: null }),
    from: () => ({
      select: () => ({
        in: async () => ({
          data: [{ doc_type: "contract", label_en: "Contract", label_th: THAI_CONTRACT }],
          error: null,
        }),
      }),
    }),
  } as unknown as SupabaseClient;
}

const OK_GATE = { allowed: true, reason: "ok", message: null, missing_files: [], absent_doc_types: [], docs_total: 1, docs_embedded: 1, critical_total: 1, critical_embedded: 1 };

console.log("\nKarant — the answer contract\n");

// --- 1. the gate refuses BEFORE retrieval and BEFORE the model -------------
{
  let retrieved = 0, called = 0;
  const r = await answerQuestion({
    supabase: db({ ...OK_GATE, absent_doc_types: ["contract"] }),
    projectIds: ["p1"], question: "What are the penalty terms?", modelId: "m",
    requiredDocTypes: ["contract"],
    retrieve: async () => { retrieved++; return { chunks: [chunk()] }; },
    deps: { call: (async () => { called++; return { ok: true, text: "x", blocks: [] } as unknown as CallResult; }) as never },
  });

  check("a required type absent everywhere gives ABSENT", r.state === "absent", r.state);
  check("the refusal names the missing contract in Thai",
    r.state === "absent" && r.sentence.includes(THAI_CONTRACT),
    r.state === "absent" ? r.sentence.slice(-58) : "");
  check("CANARY: nothing was retrieved", retrieved === 0, `${retrieved} retrieval(s)`);
  check("CANARY: no model was paid", called === 0, `${called} model call(s)`);
}

// --- 2. silent is not absent ------------------------------------------------
{
  let called = 0;
  const r = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "Who owns the coffee machine?",
    modelId: "m", retrieve: async () => ({ chunks: [] }),
    deps: { call: (async () => { called++; return { ok: true, text: "x", blocks: [] } as unknown as CallResult; }) as never },
  });
  check("nothing retrieved gives SILENT, not absent", r.state === "silent", r.state);
  check("the silent sentence says nothing is missing",
    r.state === "silent" && /Nothing is missing/.test(r.sentence));
  check("no model was paid to say nothing", called === 0, `${called} model call(s)`);
}

// --- 3. the answered path ---------------------------------------------------
{
  const evidence = [chunk()];
  const r = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m", retrieve: async () => ({ chunks: evidence }),
    deps: {
      call: (async () => ({
        ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
        text: `A moored buoy may not move more than 500 metres, per ${THAI_CLAUSE}.`,
        blocks: [{
          type: "text",
          text: "A moored buoy may not move more than 500 metres.",
          citations: [{ document_index: 0, cited_text: THAI_CLAUSE }],
        }],
      })) as never,
    },
  });
  check("a supported answer is ANSWERED", r.state === "answered", r.state);
  check("its citation survives validation",
    r.state === "answered" && r.citations.length === 1 && r.dropped.length === 0,
    r.state === "answered" ? `${r.citations.length} kept, ${r.dropped.length} dropped` : "");
}

// --- 4. a fabricated citation is dropped, and the sentence is flagged -------
{
  const r = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m", retrieve: async () => ({ chunks: [chunk()] }),
    deps: {
      call: (async () => ({
        ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
        text: "A moored buoy may not move more than 900 metres from its installed position.",
        blocks: [{
          type: "text", text: "…",
          // A quote that is NOT in the evidence, and an index that does not exist.
          citations: [
            { document_index: 0, cited_text: "ไม่เกิน ๙๐๐ เมตร" },
            { document_index: 5, cited_text: THAI_CLAUSE },
          ],
        }],
      })) as never,
    },
  });
  check("a fabricated quote and a bad index are both dropped",
    r.state === "answered" && r.citations.length === 0 && r.dropped.length === 2,
    r.state === "answered" ? r.dropped.map((d) => d.reason).join(", ") : r.state);
  check("the now-unsupported sentence is reported as uncited",
    r.state === "answered" && r.uncited.length > 0,
    r.state === "answered" ? `${r.uncited.length} uncited sentence(s)` : "");
}

// --- 5. a non-citable passage may inform but not be quoted ------------------
{
  const r = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m",
    retrieve: async () => ({ chunks: [chunk({ citable: false, anchor_kind: "pdf_ocr" })] }),
    deps: {
      call: (async () => ({
        ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
        text: "A moored buoy may not move more than 500 metres.",
        blocks: [{ type: "text", text: "…", citations: [{ document_index: 0, cited_text: THAI_CLAUSE }] }],
      })) as never,
    },
  });
  check("a transcription is refused as a quotation",
    r.state === "answered" && r.dropped[0]?.reason === "not_citable",
    r.state === "answered" ? r.dropped[0]?.reason : r.state);
}

// --- 6. cross-project: absent only where absent EVERYWHERE ------------------
{
  /*
    Two projects, one holding the contract. S5 box 9 wants the question answered
    from the pair — refusing because ONE of them lacks it would make every
    cross-project question fail on an uneven corpus, which is every real corpus.
  */
  let calls = 0;
  const supabase = {
    rpc: async () => {
      calls++;
      return {
        data: [calls === 1
          ? { ...OK_GATE, absent_doc_types: ["contract"] }
          : { ...OK_GATE, absent_doc_types: [] }],
        error: null,
      };
    },
    from: () => ({ select: () => ({ in: async () => ({ data: [], error: null }) }) }),
  } as unknown as SupabaseClient;

  const r = await answerQuestion({
    supabase, projectIds: ["p1", "p2"], question: "What are the penalty terms?",
    modelId: "m", requiredDocTypes: ["contract"],
    retrieve: async () => ({ chunks: [chunk()] }),
    deps: {
      call: (async () => ({
        ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
        text: "Penalties are 0.1 percent per day.",
        blocks: [{ type: "text", text: "…", citations: [{ document_index: 0, cited_text: THAI_CLAUSE }] }],
      })) as never,
    },
  });
  check("a type held by ONE of two projects does not refuse the pair",
    r.state === "answered", r.state === "absent" ? r.sentence.slice(-50) : r.state);
}

// --- 7. an unreachable gate refuses ----------------------------------------
{
  const supabase = { rpc: async () => ({ data: null, error: { message: "connection lost" } }) } as unknown as SupabaseClient;
  const r = await answerQuestion({
    supabase, projectIds: ["p1"], question: "anything", modelId: "m",
    retrieve: async () => ({ chunks: [chunk()] }),
  });
  check("a gate that cannot be reached refuses rather than guessing",
    r.state === "pending" && /Refusing rather than guessing/.test(r.sentence), r.state);
}

console.log(`\n${passed} passed · ${failed} failed`);
if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
process.exit(failed ? 1 : 0);
