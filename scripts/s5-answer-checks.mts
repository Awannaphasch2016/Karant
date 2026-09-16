import type { SupabaseClient } from "@supabase/supabase-js";
import { answerQuestion } from "../src/lib/answer/answer.ts";
import type { RetrievedChunk } from "../src/lib/answer/cite.ts";
import type { CallResult } from "../src/lib/ai/client.ts";
import { summary } from "./lib/summary.mjs";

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
          /*
            A quote that is NOT in the evidence, an index that does not exist —
            and one good citation alongside them.

            The good one is not padding. Without it every citation would be
            dropped, and an answer with no surviving citation is now refused
            outright rather than rendered, so this case would have tested the
            wholesale refusal instead of the thing it names. The MIXED response
            is also the realistic one: models get some spans right and some
            wrong in the same reply.
          */
          citations: [
            { document_index: 0, cited_text: "ไม่เกิน ๙๐๐ เมตร" },
            { document_index: 5, cited_text: THAI_CLAUSE },
            { document_index: 0, cited_text: THAI_CLAUSE },
          ],
        }],
      })) as never,
    },
  });
  check("a fabricated quote and a bad index are both dropped",
    r.state === "answered" && r.citations.length === 1 && r.dropped.length === 2,
    r.state === "answered" ? r.dropped.map((d) => d.reason).join(", ") : r.state);
  check("the now-unsupported sentence is reported as uncited",
    r.state === "answered" && r.uncited.length > 0,
    r.state === "answered" ? `${r.uncited.length} uncited sentence(s)` : "");
}

// --- 4b. when EVERY citation fails, it is not an answer ---------------------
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
          citations: [{ document_index: 0, cited_text: "ไม่เกิน ๙๐๐ เมตร" }],
        }],
      })) as never,
    },
  });
  /*
    Measured on the real corpus 2026-08-03: a question the documents do not
    cover still retrieved eight loosely-matching chunks, so `silent` was never
    reached, and a zero-citation reply came back as `answered`. The product
    promises every answer resolves to a real clause; this is where that is
    enforced.
  */
  check("an answer whose every citation was dropped is NOT answered",
    r.state === "silent", r.state);
  check("and the refusal says the quotes were not in the passages",
    r.state === "silent" && /do not contain the text/.test(r.sentence),
    r.state === "silent" ? r.sentence.slice(0, 48) : "");
  check("and what was refused is still reported",
    r.state === "silent" && (r.dropped?.length ?? 0) === 1,
    r.state === "silent" ? `${r.dropped?.length ?? 0} dropped` : "");
}

// --- 5. a non-citable passage may inform but not be quoted ------------------
{
  const r = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m",
    /*
      An OCR transcription and a clean text-layer passage, both quoted. The
      second is what keeps this a test of `not_citable` rather than of the
      zero-surviving-citation refusal.
    */
    retrieve: async () => ({ chunks: [chunk({ citable: false, anchor_kind: "pdf_ocr" }), chunk()] }),
    deps: {
      call: (async () => ({
        ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
        text: "A moored buoy may not move more than 500 metres.",
        blocks: [{
          type: "text", text: "…",
          citations: [
            { document_index: 0, cited_text: THAI_CLAUSE },
            { document_index: 1, cited_text: THAI_CLAUSE },
          ],
        }],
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

/*
  --- 6a. WHAT THE QUESTION NEEDS DECIDES THE GATE — issue #18 ---------------

  Ruled 2026-09-15: 0017 is the intended behaviour. A project holding no
  contract, SOW, TOR or cost sheet answers questions that need none of them,
  refuses those that do, and holds EVERY question while commercial documents
  are still indexing. Each row below is what `coverage_gate` returns for the
  `p_needs_commercial` the stub was asked — and the stub records what it was
  asked, because a gate consulted with one question and classified with another
  is the failure `classify()` now refuses on.
*/
{
  const NO_COMMERCIAL = {
    reason: "no_commercial_documents_uploaded", message: null, missing_files: [],
    absent_doc_types: ["contract", "cost_sheet", "sow", "tor"],
    docs_total: 1, docs_embedded: 1, critical_total: 0, critical_embedded: 0,
  };
  const NOT_READY = {
    reason: "commercial_documents_not_ready", allowed: false, message: null,
    missing_files: [THAI_CONTRACT + ".pdf"], absent_doc_types: ["cost_sheet", "sow", "tor"],
    docs_total: 2, docs_embedded: 1, critical_total: 1, critical_embedded: 0,
  };

  /** A gate stub per project id that answers as 0017 does for the value it is passed. */
  function gates(byProject: Record<string, (needs: boolean) => Record<string, unknown>>) {
    const asked: boolean[] = [];
    const supabase = {
      rpc: async (_fn: string, args: { p_project_id: string; p_needs_commercial: boolean }) => {
        asked.push(args.p_needs_commercial);
        return { data: [byProject[args.p_project_id](args.p_needs_commercial)], error: null };
      },
      from: () => ({ select: () => ({ in: async () => ({
        data: [{ doc_type: "contract", label_en: "Contract", label_th: THAI_CONTRACT }], error: null,
      }) }) }),
    } as unknown as SupabaseClient;
    return { supabase, asked };
  }
  const noCommercial = (needs: boolean) => ({ ...NO_COMMERCIAL, allowed: !needs });
  const notReady = () => NOT_READY;

  {
    let retrieved = 0, called = 0;
    const g = gates({ p1: noCommercial });
    const r = await answerQuestion({
      supabase: g.supabase, projectIds: ["p1"], question: "What does the project specification say?",
      modelId: "m", requiredDocTypes: [],
      retrieve: async () => { retrieved++; return { chunks: [] }; },
      deps: { call: (async () => { called++; return { ok: true, text: "x", blocks: [] } as unknown as CallResult; }) as never },
    });
    check("#18: a non-commercial question on a notes-only project is SEARCHED, not refused",
      retrieved === 1 && r.state === "silent", `${r.state}, ${retrieved} retrieval(s)`);
    check("the gate was asked the same question the answer path classified",
      g.asked.length === 1 && g.asked[0] === false, `p_needs_commercial = ${g.asked.join(",")}`);
    const s = r.state === "silent" ? r.sentence : "";
    check("its Silent does NOT say nothing is missing", s !== "" && !/Nothing is missing/.test(s), s.slice(0, 70));
    check("it says what is not here", /no contract, statement of work, TOR or cost sheet has been uploaded to this project/.test(s),
      s.slice(-110));
    check("no model was paid to say nothing", called === 0, `${called} model call(s)`);
  }

  {
    const g = gates({ p1: noCommercial });
    const r = await answerQuestion({
      supabase: g.supabase, projectIds: ["p1"], question: "How far may a buoy drift?",
      modelId: "m", requiredDocTypes: [],
      retrieve: async () => ({ chunks: [chunk()] }),
      deps: {
        call: (async () => ({
          ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
          text: "A moored buoy may not move more than 900 metres.",
          // guard-allow:no-thai-in-ui — a fabricated Thai quote, not in the evidence
          blocks: [{ type: "text", text: "…", citations: [{ document_index: 0, cited_text: "ไม่เกิน ๙๐๐ เมตร" }] }],
        })) as never,
      },
    });
    const s = r.state === "silent" ? r.sentence : "";
    check("the after-validation Silent is qualified the same way",
      /do not contain the text/.test(s) && !/Nothing is missing/.test(s) && /no contract/.test(s), s.slice(-90));
  }

  {
    let retrieved = 0;
    const g = gates({ p1: noCommercial });
    const r = await answerQuestion({
      supabase: g.supabase, projectIds: ["p1"], question: "What are the penalty terms?",
      modelId: "m", requiredDocTypes: ["contract"],
      retrieve: async () => { retrieved++; return { chunks: [chunk()] }; },
    });
    check("the same project REFUSES a commercial question as absent, before retrieval",
      r.state === "absent" && retrieved === 0, `${r.state}, ${retrieved} retrieval(s)`);
    check("and asked the gate a commercial question", g.asked[0] === true, `p_needs_commercial = ${g.asked.join(",")}`);
  }

  {
    let retrieved = 0;
    const r = await answerQuestion({
      supabase: gates({ p1: notReady }).supabase, projectIds: ["p1"],
      question: "What does the project specification say?", modelId: "m", requiredDocTypes: [],
      retrieve: async () => { retrieved++; return { chunks: [chunk()] }; },
    });
    check("commercial documents still indexing HOLD a non-commercial question, before retrieval",
      r.state === "pending" && retrieved === 0, `${r.state}, ${retrieved} retrieval(s)`);
    check("and the hold names the file that is indexing",
      r.state === "pending" && r.sentence.includes(THAI_CONTRACT), r.state === "pending" ? r.sentence.slice(0, 80) : "");
  }

  /*
    ORDER. A notes-only project listed FIRST used to be "the worst row" — the
    first whose reason is not `ok` — and was the only row classified. Now that
    it proceeds, that would hide the second project's contract still indexing.
  */
  {
    let retrieved = 0;
    const g = gates({ p1: noCommercial, p2: notReady });
    const r = await answerQuestion({
      supabase: g.supabase, projectIds: ["p1", "p2"],
      question: "What does the project specification say?", modelId: "m", requiredDocTypes: [],
      retrieve: async () => { retrieved++; return { chunks: [chunk()] }; },
    });
    check("cross-project: a proceeding notes-only project does not hide an indexing one",
      r.state === "pending" && retrieved === 0, `${r.state}, ${retrieved} retrieval(s)`);

    const { classify } = await import("../src/lib/answer/gate.ts");
    const firstNonOk = [noCommercial(false), notReady()].find((x) => x.reason !== "ok")!;
    check("CANARY: classifying only the first non-ok row would have PROCEEDED",
      classify(firstNonOk as never, { needsCommercial: false }).state === "proceed",
      "so classifying every row is what makes the difference");
  }

  {
    const g = gates({ p1: noCommercial, p2: () => OK_GATE });
    const r = await answerQuestion({
      supabase: g.supabase, projectIds: ["p1", "p2"], question: "Who owns the coffee machine?",
      modelId: "m", requiredDocTypes: [], retrieve: async () => ({ chunks: [] }),
    });
    const s = r.state === "silent" ? r.sentence : "";
    check("cross-project Silent counts the projects holding no commercial document",
      /uploaded to 1 of the 2 projects in scope/.test(s), s.slice(-100));
  }
}

/*
  --- 6b. CORPUS-DERIVED SUGGESTIONS ----------------------------------------

  `PHASE-1.md` cut the intake form — "a form in front of a question box kills
  adoption" — and left shortcut chips. A HARD-CODED chip list reintroduces the
  same failure in miniature: it invites a click that earns a refusal naming a
  document nobody uploaded. So a suggestion may only exist where the scope holds
  a type that could answer it.
*/
{
  const { chipsFor } = await import("../src/lib/answer/chips.ts");

  check("chips: no documents, no suggestions", chipsFor([]).length === 0);

  check("chips: a contract project is offered contract questions",
    chipsFor(["contract"]).every((c) => c.docType === "contract") && chipsFor(["contract"]).length > 0,
    chipsFor(["contract"]).map((c) => c.questionKey).join(" · "));

  /*
    A CHIP CARRIES A KEY, AND A KEY THAT RESOLVES TO NOTHING RENDERS ITSELF.

    `t()` falls back to the key when it finds no string, which is right on
    screen — `chip.contract1` names what is missing — and useless as a silent
    failure mode: a typo here would put a dotted identifier in front of a
    client. Every key every chip can emit is checked against BOTH dictionaries.
  */
  {
    const en = (await import("../src/messages/en.json", { with: { type: "json" } })).default;
    const th = (await import("../src/messages/th.json", { with: { type: "json" } })).default;
    const at = (src: unknown, key: string) =>
      key.split(".").reduce<unknown>(
        (n, part) => (n && typeof n === "object" ? (n as Record<string, unknown>)[part] : undefined),
        src);

    const everyType = [
      "contract", "cost_sheet", "sow", "tor", "test_case", "test_report", "uat",
      "srs", "risk_register", "project_plan", "traceability", "meeting_record",
      "delivery_doc",
    ];
    const keys = chipsFor(everyType, 99).map((c) => c.questionKey);
    const missing = keys.filter((k) => typeof at(en, k) !== "string" || typeof at(th, k) !== "string");
    check("chips: every suggestion key resolves in BOTH dictionaries",
      keys.length > 0 && missing.length === 0,
      missing.length ? missing.join(", ") : `${keys.length} keys, en + th`);
  }

  /*
    `unclassified` is the second-largest type in this corpus and deliberately
    suggests nothing: the name means the classifier could not tell what the
    document is, so any promise made on its behalf is a guess.
  */
  check("chips: `unclassified` suggests nothing, on purpose",
    chipsFor(["unclassified"]).length === 0);

  check("chips: a type with no suggestions does not throw",
    chipsFor(["a_type_that_does_not_exist"]).length === 0);

  const many = chipsFor(["contract", "sow", "tor", "test_case", "uat", "srs", "risk_register"], 4);
  check("chips: capped, so this stays a nudge and not a form", many.length === 4, `${many.length}`);

  /*
    CANARY: the derivation must be able to produce NOTHING. If chips appeared
    for a scope holding nothing suggestable, the whole point — never invite a
    question the corpus cannot answer — would be decoration.
  */
  check("chips: CANARY — a scope of only unsuggestable types yields no chips",
    chipsFor(["unclassified", "a_type_that_does_not_exist"]).length === 0);
}

/*
  --- 6c. DEMO MODE RELAXES TWO REFUSALS, AND SAYS SO -----------------------

  It exists so the product can be demonstrated: a tool whose best output is
  "that document was never uploaded" is hard to show. What it must never do is
  produce an answer indistinguishable from a grounded one.
*/
{
  /* The gate would refuse — absent — and in demo mode it answers anyway. */
  const r = await answerQuestion({
    supabase: db({ ...OK_GATE, absent_doc_types: ["contract"] }),
    projectIds: ["p1"], question: "What are the penalty terms?", modelId: "m",
    requiredDocTypes: ["contract"],
    demoMode: true,
    retrieve: async () => ({ chunks: [chunk()] }),
    deps: {
      call: (async () => ({
        ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
        text: `The limit is 500 metres, per «${THAI_CLAUSE}».`,
        blocks: [{ type: "text", text: "…" }],
      })) as never,
    },
  });
  check("demo mode answers where the gate would have refused",
    r.state === "answered", r.state);
  check("and the overridden refusal travels with the answer",
    r.state === "answered" && (r.demoRelaxed?.length ?? 0) > 0,
    r.state === "answered" ? `${r.demoRelaxed?.length ?? 0} recorded` : "");
  check("and the refusal it overrode names the missing contract",
    r.state === "answered" && (r.demoRelaxed ?? []).some((d) => d.includes(THAI_CONTRACT)),
    r.state === "answered" ? (r.demoRelaxed ?? [])[0]?.slice(-46) : "");

  /* The second refusal: no surviving citation is normally not an answer. */
  const none = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m", demoMode: true,
    retrieve: async () => ({ chunks: [chunk()] }),
    deps: {
      call: (async () => ({
        ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
        text: "A moored buoy may not move more than 900 metres.",
        blocks: [{ type: "text", text: "…", citations: [{ document_index: 0, cited_text: "ไม่เกิน ๙๐๐ เมตร" }] }],
      })) as never,
    },
  });
  check("demo mode answers even when every citation was dropped",
    none.state === "answered", none.state);

  /*
    CANARY: the SAME calls without demo mode must still refuse. Without this,
    both checks above pass for an implementation that never refused at all.
  */
  const strict = await answerQuestion({
    supabase: db({ ...OK_GATE, absent_doc_types: ["contract"] }),
    projectIds: ["p1"], question: "What are the penalty terms?", modelId: "m",
    requiredDocTypes: ["contract"],
    retrieve: async () => ({ chunks: [chunk()] }),
    deps: { call: (async () => ({ ok: true, text: "x", blocks: [] })) as never },
  });
  check("CANARY: without demo mode the same question is still refused",
    strict.state === "absent", strict.state);
}

// --- 7. an unreachable gate refuses ----------------------------------------
{
  const supabase = { rpc: async () => ({ data: null, error: { message: "connection lost" } }) } as unknown as SupabaseClient;
  const r = await answerQuestion({
    supabase, projectIds: ["p1"], question: "anything", modelId: "m",
    /*
      Explicitly none, so this test still fails where it says it does. Since the
      router landed, OMITTING this asks the answer path to derive it, which
      needs `question_triggers` — and this stub has no `from`, so the run would
      refuse one step earlier and this check would pass without ever reaching
      the gate. The next case covers that path deliberately.
    */
    requiredDocTypes: [],
    retrieve: async () => ({ chunks: [chunk()] }),
  });
  check("a gate that cannot be reached refuses rather than guessing",
    r.state === "pending" && /Refusing rather than guessing/.test(r.sentence), r.state);
}

// --- 7b. an unreachable question vocabulary refuses too ---------------------
{
  const supabase = {
    rpc: async () => ({ data: [{ allowed: true, reason: "ok", message: "", missing_files: [], absent_doc_types: [] }], error: null }),
  } as unknown as SupabaseClient;
  const r = await answerQuestion({
    supabase, projectIds: ["p1"], question: "What are the penalty terms?", modelId: "m",
    deps: { loadTriggers: async () => { throw new Error("connection lost"); } },
    retrieve: async () => ({ chunks: [chunk()] }),
  });
  /*
    Falling back to "no required types" here would answer a commercial question
    while unable to tell whether it was one — the failure this whole step exists
    to close, restored quietly at the one point nobody would look.
  */
  check("a question router that cannot be reached refuses rather than assuming non-commercial",
    r.state === "pending" && /Refusing rather than guessing/.test(r.sentence), r.state);
}

/*
  --- 8. THE QUOTE FALLBACK -------------------------------------------------

  Measured 2026-08-03: OpenRouter's Anthropic-shaped endpoint returns NO
  `citations` array. On that route the quoted spans in the prose are the only
  remaining evidence of provenance, so they are extracted and judged by the same
  validator.
*/
{
  const evidence = [chunk()];
  const say = (text: string) => (async () => ({
    ok: true, provider: "openrouter", model: "haiku", inputTokens: 1, outputTokens: 1,
    text,
    // No citations array at all — exactly what the shim returns.
    blocks: [{ type: "text", text }],
  })) as never;

  const good = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m", retrieve: async () => ({ chunks: evidence }),
    deps: { call: say(`The limit is 500 metres, per «${THAI_CLAUSE}».`) },
  });

  check("with no native citations, quoted spans are recovered",
    good.state === "answered" && good.citations.length === 1,
    good.state === "answered" ? `${good.citations.length} recovered` : good.state);
  check("and the result says the provenance is weaker",
    good.state === "answered" && good.citationSource === "quoted-spans",
    good.state === "answered" ? good.citationSource : "");
  check("the guillemets are stripped from what a reader sees",
    good.state === "answered" && !good.prose.includes("«") && !good.prose.includes("»"),
    good.state === "answered" ? good.prose.slice(0, 46) : "");

  // A quote nobody wrote.
  const bad = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m", retrieve: async () => ({ chunks: evidence }),
    /*
      One invented span and one real one. The real one keeps this a test of the
      DROP; with only the invented span every citation would fail and the reply
      would be refused as a whole, which case 4b covers.
    */
    deps: { call: say(`The limit is 900 metres, per «ทุ่นต้องไม่เคลื่อนที่เกิน ๙๐๐ เมตร». Section 4.2 says «${THAI_CLAUSE}».`) },
  });
  check("a quoted span that is NOT in the evidence is dropped",
    bad.state === "answered" && bad.citations.length === 1 && bad.dropped.length === 1,
    bad.state === "answered" ? bad.dropped[0]?.reason : bad.state);
  check("and its sentence is reported as uncited",
    bad.state === "answered" && bad.uncited.length > 0,
    bad.state === "answered" ? `${bad.uncited.length} uncited` : "");

  // The same clause quoted twice is one citation, not two.
  const twice = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m", retrieve: async () => ({ chunks: evidence }),
    deps: { call: say(`«${THAI_CLAUSE}» applies. To repeat: «${THAI_CLAUSE}».`) },
  });
  check("the same span quoted twice counts once",
    twice.state === "answered" && twice.citations.length === 1,
    twice.state === "answered" ? `${twice.citations.length} citation(s)` : "");

  // The citable rule applies identically on this path.
  const ocr = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m",
    /*
      The same clause in two files — an OCR transcription and a clean text
      layer. This corpus really does that: the test suite is filed twice, as a
      test report and again as a UAT report. The distinctiveness rule cites both
      documents, so the transcription can be refused while the answer stands.
    */
    retrieve: async () => ({
      chunks: [
        chunk({ citable: false, anchor_kind: "pdf_ocr" }),
        chunk({ id: "c2", document_id: "d2", filename: "SOW.pdf" }),
      ],
    }),
    deps: { call: say(`The limit is 500 metres, per «${THAI_CLAUSE}».`) },
  });
  check("a transcription is refused on the fallback path too",
    ocr.state === "answered" && ocr.dropped[0]?.reason === "not_citable",
    ocr.state === "answered" ? ocr.dropped[0]?.reason : ocr.state);

  /*
    CANARY: when the transport DOES return native citations, the fallback must
    not fire. Otherwise the better signal would be silently replaced by the
    weaker one wherever a model also happened to use guillemets.
  */
  const nativeRun = await answerQuestion({
    supabase: db(OK_GATE), projectIds: ["p1"], question: "How far may a buoy drift?",
    modelId: "m", retrieve: async () => ({ chunks: evidence }),
    deps: {
      call: (async () => ({
        ok: true, provider: "anthropic", model: "sonnet", inputTokens: 1, outputTokens: 1,
        text: `The limit is 500 metres, per «${THAI_CLAUSE}».`,
        blocks: [{ type: "text", text: "…", citations: [{ document_index: 0, cited_text: THAI_CLAUSE }] }],
      })) as never,
    },
  });
  check("CANARY: native citations are preferred when present",
    nativeRun.state === "answered" && nativeRun.citationSource === "native",
    nativeRun.state === "answered" ? nativeRun.citationSource : "");
}

if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
summary({ name: "answer-checks", passed, failed });
