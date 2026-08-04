import pg from "pg";
import type { SupabaseClient } from "@supabase/supabase-js";
import { answerQuestion } from "../src/lib/answer/answer.ts";
import type { RetrievedChunk } from "../src/lib/answer/cite.ts";
import { resolveModel } from "../src/lib/ai/catalogue.ts";
import { nfc, foldThaiDigits, segmentThai } from "../src/lib/ingest/normalise.ts";

/**
 * The answer path against a REAL model and the REAL corpus.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS ALONGSIDE `answer-checks`
 * ---------------------------------------------------------------------------
 *
 * That suite stubs the vendor, which is right: it tests the ORCHESTRATION, and
 * a stub makes the order provable and free. What a stub cannot test is the one
 * assumption the whole citation contract rests on — that a `document` block with
 * `citations: { enabled: true }` comes back with a `citations` array shaped the
 * way `cite.ts` reads it, THROUGH OPENROUTER'S ANTHROPIC SHIM.
 *
 * Every part of that is a guess until it is called once. Native citations are an
 * Anthropic feature; the shim forwards Anthropic-shaped requests to Anthropic
 * models, which is reason to expect it works and not evidence that it does.
 *
 * Costs money. A handful of documents at Haiku prices, and it says what it
 * spent.
 */

/*
  THE DEFAULT QUESTION IS THAI, AND THAT IS A FINDING RATHER THAN A PREFERENCE.

  The first run asked in English and came back SILENT — correctly. This probe
  supplies no embedding, so retrieval is LEXICAL ONLY, and an English question
  shares no lexemes with a Thai corpus. Nothing matched, so the answer path did
  exactly what it should: reported that the documents are silent, and paid no
  model to say so.

  Reaching Thai text from an English question needs either the dense leg (bge-m3
  is multilingual) or the bilingual glossary S5 asks for and that is still
  unbuilt. Neither is available from a plain Node script — `workers-ai.ts` is
  `server-only` — so this probe asks in the corpus's own language, which is
  enough to test what it is here to test: the shape of a citation.
*/
const QUESTION = process.argv.find((a) => a.startsWith("--q="))?.split("=")[1]
  // guard-allow:no-thai-in-ui — a probe question in the corpus's language
  ?? "ผู้รับจ้างต้องตรวจสอบตำแหน่งทุ่นบ่อยแค่ไหน";
const PROJECT_LIKE = process.argv.find((a) => a.startsWith("--project="))?.split("=")[1] ?? "";

/*
  SELECTING A PROJECT BY ID, because some project names cannot be typed at this
  shell. `ทุ่นทะเล` is the project S5's headline acceptance box names, and passing
  it as `--project=` depends on the console code page surviving intact — which on
  Windows it does not, so the match silently found nothing. An id is unambiguous.
*/
const PROJECT_ID = process.argv.find((a) => a.startsWith("--project-id="))?.split("=")[1] ?? "";

/*
  COMMA-SEPARATED IDS, for the cross-project box. S5 requires that a question
  asked across two projects of the SAME CLIENT draws on both — and that the same
  call across two clients is refused server-side by `karant_search`. One id
  cannot exercise either.
*/
const PROJECT_IDS = PROJECT_ID ? PROJECT_ID.split(",").map((x) => x.trim()).filter(Boolean) : [];

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();
const { rows: [me] } = await c.query(
  `select m.user_id, m.org_id from org_members m order by role_rank(m.role) desc limit 1`);
await c.query("begin");
await c.query("set local role authenticated");
await c.query("select set_config($1,$2,true)",
  ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

const { rows: projects } = await c.query(
  `select p.id, p.name from projects p
    where ($1 = '' or p.name like '%' || $1 || '%')
      and (cardinality($2::uuid[]) = 0 or p.id = any($2::uuid[]))
      and (cardinality($2::uuid[]) > 0 or exists (select 1 from chunks k where k.project_id = p.id))
    order by p.name`, [PROJECT_LIKE, PROJECT_IDS]);

if (!projects.length) { console.error("No project with chunks matched."); process.exit(1); }
const project = projects[0];
/* Every matched project, so a cross-project question really spans them. */
const projectIds: string[] = projects.map((p) => p.id);

/*
  A Supabase-shaped shim over the same connection. The FUNCTIONS are the real
  ones — `coverage_gate` and `doc_type_labels` behave exactly as they do in the
  app, including RLS, because the role and claims are set above.
*/
const supabase = {
  rpc: async (name: string, params: Record<string, unknown> = {}) => {
    const keys = Object.keys(params).filter((k) => params[k] !== undefined);
    const args = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
    try {
      const r = await c.query(`select * from ${name}(${args})`, keys.map((k) => params[k]));
      return { data: r.rows, error: null };
    } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  },
  from: (table: string) => ({
    select: (cols: string) => ({
      in: async (col: string, vals: string[]) => {
        const r = await c.query(`select ${cols} from ${table} where ${col} = any($1)`, [vals]);
        return { data: r.rows, error: null };
      },
      /*
        Awaitable with no filter, because `question_triggers` is read whole —
        it is vocabulary, not tenant data. Supabase's builder is a thenable, so
        matching that shape here keeps the probe honest about what the app does.
      */
      then: (ok: (v: unknown) => unknown, err: (e: unknown) => unknown) =>
        c.query(`select ${cols} from ${table}`)
          .then((r) => ok({ data: r.rows, error: null }), err),
    }),
  }),
} as unknown as SupabaseClient;

/*
  Defaults to the OPENROUTER route, because the shim is the thing under test.
  `resolveModel("answer", null)` returns Claude Sonnet 5 direct, which would
  test Anthropic's own API — worth doing, but it is not the assumption anyone
  is unsure about.
*/
const modelId = process.argv.find((a) => a.startsWith("--model="))?.split("=")[1]
  ?? "openrouter-claude-haiku-4-5";
void resolveModel;

console.log(`\nKarant — the answer path, live\n`);
console.log(`  project : ${projects.map((p) => p.name).join("  +  ")}`);
console.log(`  question: ${QUESTION}`);
console.log(`  model   : ${modelId}\n`);

/*
  Retrieval through `karant_search`, so this exercises the single-client
  assertion too rather than reaching past it to `search_chunks`.
*/
async function retrieve(question: string): Promise<{ chunks: RetrievedChunk[] }> {
  /*
    Prepared the same way the chunks were: NFC, segment, fold Thai digits. The
    first version passed the raw question straight through as `p_query_seg` —
    the exact mistake `prepareQuery` exists to prevent. Postgres has no Thai
    text-search configuration, so an unsegmented Thai sentence becomes ONE
    lexeme and `ts_rank` returns 0 without erroring.
  */
  const querySeg = foldThaiDigits(segmentThai(nfc(question)));
  const { rows } = await c.query(
    `select chunk_id::text as id, document_id, filename, text, citable, anchor_kind, page_index, project_id
       from karant_search($1::uuid[], $2, null, 8, 50, 2)`,
    [projectIds, querySeg]);
  return { chunks: rows as RetrievedChunk[] };
}

const result = await answerQuestion({
  supabase,
  projectIds,
  question: QUESTION,
  modelId,
  retrieve,
});

/*
  WHERE THE EVIDENCE CAME FROM, per project.

  The cross-project box is not satisfied by an answer that merely succeeds while
  two ids were passed. It requires the answer to REST on both, so this counts the
  chunks actually retrieved per project. An earlier version of this probe passed
  only `project.id` — every "cross-project" run was quietly single-project and
  would have proved nothing while looking green.
*/
if ("evidence" in result && Array.isArray(result.evidence) && projects.length > 1) {
  const byProject = new Map<string, number>();
  for (const e of result.evidence as { project_id?: string }[]) {
    const nm = projects.find((p) => p.id === e.project_id)?.name ?? "(unknown)";
    byProject.set(nm, (byProject.get(nm) ?? 0) + 1);
  }
  console.log("  evidence by project:");
  for (const p of projects) {
    const n = byProject.get(p.name) ?? 0;
    console.log(`    ${n ? "->" : "  "} ${p.name}: ${n} chunk(s)`);
  }
  console.log(`    projects contributing: ${[...byProject.values()].filter((n) => n > 0).length} of ${projects.length}`);
}

console.log(`  STATE: ${result.state}\n`);

if (result.state === "answered") {
  console.log("  ---- answer ----");
  console.log("  " + result.prose.replace(/\n/g, "\n  ").slice(0, 1200));
  console.log("\n  ---- citations ----");
  console.log(`  ${result.citations.length} valid · ${result.dropped.length} dropped`);
  for (const v of result.citations.slice(0, 6)) {
    console.log(`    OK   ${v.chunk.filename.slice(0, 34)} p${(v.chunk.page_index ?? 0) + 1}`);
    console.log(`         "${v.citedText.slice(0, 70)}"`);
  }
  for (const d of result.dropped.slice(0, 6)) {
    console.log(`    DROP ${d.reason}: ${d.detail.slice(0, 76)}`);
  }
  if (result.uncited.length) {
    console.log(`\n  ${result.uncited.length} sentence(s) with no surviving citation:`);
    for (const s of result.uncited.slice(0, 3)) console.log(`    · ${s.slice(0, 90)}`);
  }
  console.log(`\n  evidence sent: ${result.evidence.length} chunk(s)` +
    `  ·  model: ${result.model}` +
    (result.usd != null ? `  ·  cost: $${result.usd.toFixed(6)}` : "  ·  cost not reported"));

  /*
    THE ASSUMPTION UNDER TEST, stated as a verdict rather than left to the eye.
    Zero citations from a model that was given citable documents and asked to
    cite them means the feature did not survive the transport, whatever the
    prose looks like.
  */
  console.log(`
  CITATION SOURCE: ${result.citationSource}` +
    (result.citationSource === "native"
      ? "  (character offsets available)"
      : "  (chunk-level only — no character offsets on this transport)"));
} else {
  console.log("  " + ("sentence" in result ? result.sentence : JSON.stringify(result)));
}

await c.query("rollback");
await c.end();
