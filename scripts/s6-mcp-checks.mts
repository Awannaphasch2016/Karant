import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { summary } from "./lib/summary.mjs";

/**
 * The MCP server, driven by a client that is not Anthropic's.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS, AND WHY IT IS HAND-ROLLED
 * ---------------------------------------------------------------------------
 *
 * S6 asks for two things this can speak to:
 *
 *   - "All 7 MCP tools respond correctly through the Inspector"
 *   - "The server works in Claude Code **and** one non-Anthropic client"
 *
 * The Inspector is a desktop GUI, so nothing automated can tick that box. But
 * the substance underneath it — do the tools exist, and does each answer
 * when called — is testable, and until it is tested the Inspector run is a
 * debugging session rather than a confirmation.
 *
 * The JSON-RPC is written out by hand rather than imported from
 * `@modelcontextprotocol/sdk`, deliberately. A client built from the same SDK as
 * the server proves the two halves of one library agree. The box is about a
 * DIFFERENT client, and the only honest way to approach that with code is to
 * speak the wire protocol directly: newline-delimited JSON-RPC 2.0 over stdio.
 * If this passes, the server is not relying on anything SDK-specific.
 *
 * It does NOT tick either box on its own. A hand-rolled client is not "a
 * non-Anthropic client" in the sense a buyer means — that means someone else's
 * product — and it is certainly not the Inspector. What it does is remove every
 * reason for those runs to fail, so what remains is a human pressing buttons.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT FOUND THE FIRST TIME IT RAN
 * ---------------------------------------------------------------------------
 *
 * The server could not start: `@modelcontextprotocol/sdk` was never installed —
 * `mcp/` had no `node_modules` at all. Three acceptance boxes had been recorded
 * as "needs a human at a keyboard" when the truth was that nothing had ever run.
 *
 * And `SUPABASE_ACCESS_TOKEN` collides. The Supabase CLI uses that name for a
 * MANAGEMENT API token (`sbp_…`) — which is what `db:types` and `db:push` need,
 * and what `.env.local` holds. `mcp/README.md` requires the same variable to be
 * a signed-in USER's `access_token`, because that is what makes RLS apply. One
 * file cannot satisfy both, so this reports the shape it was given rather than
 * letting every tool fail with an opaque 401.
 *
 *   node --env-file=.env.local scripts/s6-mcp-checks.mts
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

console.log("\nKarant — the MCP server, over the wire\n");

/* ------------------------------------------------------------ the token --- */

/*
  WRITING IS OPT-IN, and the flag is per-invocation rather than an env var.

  `karant_add_note` is the only tool here that changes anything, and it puts a
  real document into a real project. The first version called it on every run —
  which left a note behind in Disney Cruise, found only because the reply printed
  the id. A check that grows the corpus each time it runs is a check people learn
  to avoid, and the litter is indistinguishable from content.

  Same reasoning as `KARANT_ALLOW_DESTRUCTIVE_TEST` in `rls-test`: a flag passed
  on the command line stays a decision, where one sitting in `.env.local` becomes
  an ambient setting nobody remembers agreeing to.
*/
const allowWrite = process.argv.includes("--write");

/** Recognisable, so a note that survives a crash can be found and removed. */
const NOTE_SUBJECT = "MCP wire probe";

/*
  THIS SUITE PREFERRED THE CREDENTIAL THAT EXPIRES, AND SAID SO OUT LOUD.

  It read only `KARANT_MCP_ACCESS_TOKEN` — a raw access token that lasts about
  an hour — reported on it in the preamble, and told anyone who failed to go
  and set MORE of it. CLAUDE.md says the opposite and gives the reason: an
  expired access token does not error, it returns EMPTY, so an AI client
  reports a fully indexed corpus as having no documents.

  `mcp/index.mjs` has preferred `KARANT_MCP_TOKEN` since 0039. The suite that
  checks it had not caught up, so it kept steering people back to the one that
  dies overnight. Corrected 2026-08-07.
*/
const connToken = (process.env.KARANT_MCP_TOKEN ?? "").trim();
const legacyToken = (process.env.KARANT_MCP_ACCESS_TOKEN ?? "").trim();
const usingConnection = connToken.startsWith("krnt_v1.");

/* What the SERVER will actually use, which is what this suite must report on. */
const token = usingConnection ? connToken : legacyToken;
const cliToken = (process.env.SUPABASE_ACCESS_TOKEN ?? "").trim();
const looksManagement = token.startsWith("sbp_");
const looksJwt = !usingConnection && token.split(".").length === 3;

console.log(
  `  ${usingConnection ? "KARANT_MCP_TOKEN" : "KARANT_MCP_ACCESS_TOKEN"}: ${
    usingConnection ? "\x1b[32ma krnt_v1 connection — refreshes itself, does not expire\x1b[0m"
    : !token ? "\x1b[31mnot set\x1b[0m"
    : looksManagement ? "\x1b[33msbp_… — a MANAGEMENT API token, not a user JWT\x1b[0m"
    : looksJwt ? "\x1b[32ma JWT\x1b[0m"
    : "\x1b[33man unrecognised shape\x1b[0m"
  }${
    !token && cliToken.startsWith("sbp_")
      ? "\n  SUPABASE_ACCESS_TOKEN holds the Supabase CLI's sbp_ management token — a\n" +
        "  different variable with a different meaning. See mcp/index.mjs."
      : ""
  }`,
);

/*
  THE TWO THINGS A JWT CAN BE WRONG ABOUT WITHOUT LOOKING WRONG.

  Measured 2026-08-04. A well-formed user JWT was supplied and every tool still
  failed with PostgREST's `No suitable key or wrong key type` — a message about
  signature verification that says nothing about the cause.

  It had been issued by a DIFFERENT Supabase project: `localhost:3000` carried
  four `sb-<ref>-auth-token` cookies, leftovers from other projects, and the
  instruction for extracting one matched whichever came first. It was also four
  days expired.

  Both are decidable here, before anything is spawned, by reading the token's own
  claims. No verification is needed or implied — the claims are being INSPECTED
  to explain a failure, not trusted to authorise anything. Two lines of diagnosis
  beats six identical errors.
*/
if (looksJwt) {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    const target = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
    const issuerOrigin = String(payload.iss ?? "").replace(/\/auth\/v1\/?$/, "");

    if (target && issuerOrigin && issuerOrigin !== target) {
      const ref = target.replace(/^https?:\/\//, "").split(".")[0];
      console.log(
        `  \x1b[31mWRONG PROJECT\x1b[0m — issued by ${issuerOrigin}\n` +
        `                  but the app targets ${target}\n` +
        `  PostgREST refuses this with "No suitable key or wrong key type".\n` +
        `  A browser holds one cookie PER PROJECT — pin the extraction to this one:\n` +
        `    sb-${ref}-auth-token`,
      );
    }

    const exp = Number(payload.exp ?? 0) * 1000;
    if (exp && exp < Date.now()) {
      console.log(
        `  \x1b[31mEXPIRED\x1b[0m — ${new Date(exp).toISOString()}, ` +
        `about ${Math.round((Date.now() - exp) / 3_600_000)}h ago.\n` +
        `  A Supabase access token lasts about an hour; take a fresh one.`,
      );
    }
  } catch {
    console.log("  \x1b[33mthe token payload could not be decoded\x1b[0m");
  }
}
console.log("");

/* ------------------------------------------------- a minimal MCP client --- */

const child = spawn(process.execPath, ["--no-warnings", "mcp/index.mjs"], {
  stdio: ["pipe", "pipe", "pipe"],
  env: process.env,
});

let stderr = "";
child.stderr.on("data", (d) => { stderr += String(d); });

/*
  A SERVER THAT REFUSED TO START MUST NOT LOOK LIKE A HANG.

  Config is checked before the transport is attached, so a bad token exits
  immediately — and the first request then sat waiting the full 30s timeout and
  reported "initialize did not answer", which describes a slow server rather
  than one that never began. Every pending call is rejected the moment the child
  exits, with its own stderr as the reason.
*/
let exited: string | null = null;
child.on("exit", (code) => {
  exited = `the server exited (code ${code}) before answering:\n${stderr.trim().split("\n").map((l) => `      ${l}`).join("\n")}`;
  for (const [id, resolve] of pending) {
    pending.delete(id);
    resolve({ __exited: true } as unknown as Record<string, unknown>);
  }
});

const pending = new Map<number, (m: Record<string, unknown>) => void>();
createInterface({ input: child.stdout }).on("line", (line) => {
  if (!line.trim()) return;
  let msg: Record<string, unknown>;
  try { msg = JSON.parse(line); } catch { return; }
  const id = msg.id as number | undefined;
  if (typeof id === "number" && pending.has(id)) {
    pending.get(id)!(msg);
    pending.delete(id);
  }
});

let nextId = 1;
/** One JSON-RPC round trip. Rejects on timeout so a hung server fails loudly. */
function rpc(method: string, params: unknown = {}, ms = 30_000): Promise<Record<string, unknown>> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`${method} did not answer within ${ms / 1000}s`));
    }, ms);
    pending.set(id, (m) => { clearTimeout(timer); resolve(m); });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}
function notify(method: string, params: unknown = {}) {
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
}

/** The text a tool returned, whatever block shape it used. */
function textOf(result: unknown): string {
  const content = (result as { content?: { type?: string; text?: string }[] })?.content ?? [];
  return content.map((b) => b.text ?? "").join("\n");
}
const isError = (result: unknown) => Boolean((result as { isError?: boolean })?.isError);

let exitCode = 0;
try {
  /* --- 1. the handshake ---------------------------------------------------- */
  const init = await rpc("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "karant-wire-probe", version: "0.1.0" },
  });

  /*
    Refusing to start on a bad token is the server behaving correctly, so this
    is reported as a configuration state and not as a failing check — a red
    count here would say the server is broken when it is the environment.

    It still exits NON-ZERO (2, a refusal — distinct from 1, a failure), with
    no SUMMARY line: until 2026-08-21 this path exited 0, and a green run that
    tested nothing is the exact failure CLAUDE.md's runner paragraph describes.
  */
  if (exited) {
    console.log(`  \x1b[33mSKIP\x1b[0m  the server refused to start — nothing was tested\n\n${exited}\n`);
    console.log(
      "  Issue a connection on /mcp and set KARANT_MCP_TOKEN to the krnt_v1 token.\n" +
      "  It refreshes itself; an access token lasts about an hour and then returns\n" +
      "  EMPTY rather than erroring, which reads as a corpus with no documents.\n" +
      "    Supabase Dashboard, or DevTools > Application > Cookies >\n" +
      "    sb-<project-ref>-auth-token  ->  access_token\n",
    );
    child.kill();
    process.exit(2);
  }

  check(
    "the server completes an MCP handshake with a client that is not the SDK",
    Boolean((init.result as { serverInfo?: { name?: string } })?.serverInfo?.name),
    `serverInfo=${JSON.stringify((init.result as { serverInfo?: unknown })?.serverInfo ?? null)}`,
  );
  notify("notifications/initialized");

  /* --- 2. the seven tools -------------------------------------------------- */
  /*
    S6's original seven, plus the four the Software Factory added. Listed
    apart because they answer different questions of this suite: the first
    seven are what S6 promised, and a regression in one of those is a broken
    acceptance box. The factory four are newer and READ-ONLY BY DESIGN.
  */
  const S6_SEVEN = [
    "karant_whoami",
    "karant_list_projects",
    "karant_check_coverage",
    "karant_search",
    "karant_get_decisions",
    "karant_get_document",
    "karant_add_note",
  ];
  const FACTORY_FOUR = [
    "karant_list_runs",
    "karant_list_requirements",
    "karant_get_test_results",
    "karant_find_precedent",
  ];
  /*
    The decision surface — SPIKE, branch change/mcp-asks-surface, 2026-09-03.
    READ-ONLY like everything else: it lists open asks and where to answer
    them in Karant. The ANSWER half is deliberately absent — see
    docs/spec/MCP-ANSWER-SURFACE.md — and `karant_answer_ask` is asserted
    forbidden below so adding it becomes an argued decision, not a slipped line.
  */
  const ATTENTION_ONE = ["karant_list_pending_decisions"];
  const EXPECTED = [...S6_SEVEN, ...FACTORY_FOUR, ...ATTENTION_ONE];

  const listed = await rpc("tools/list");
  const tools = ((listed.result as { tools?: { name: string }[] })?.tools ?? []).map((t) => t.name);
  check("tools/list returns exactly the expected tools",
    tools.length === EXPECTED.length, `${tools.length}: ${tools.join(", ")}`);

  /*
    NOT A COUNT — a set. An added tool and a renamed one both change the number
    by zero, and this is the surface an AI client is handed: a tool that quietly
    disappeared would present as the assistant deciding not to answer.
  */
  const unexpected = tools.filter((t) => !EXPECTED.includes(t));
  check("...and nothing this suite has never heard of",
    unexpected.length === 0, unexpected.join(", ") || "no strangers");

  /*
    THE FACTORY TOOLS ARE READ-ONLY, AND THAT IS THE POINT.

    Gates exist so a person presses them. A tool that could start a run or open
    a gate would let an assistant route around the one property the Software
    Factory is built on — so the absence of `karant_start_run` and
    `karant_open_gate` is asserted rather than assumed. Adding either is a
    design decision, and this is where it gets argued.
  */
  const FORBIDDEN = [
    "karant_start_run", "karant_open_gate", "karant_advance_gate", "karant_dispatch",
    /* The ANSWER half of the decision surface. An MCP tool that resolved an
       ask would clear the human-in-the-loop boundary from inside a chat
       window — a posture change awaiting a ruling, not a feature to slip in. */
    "karant_answer_ask", "karant_approve", "karant_decide",
  ];
  const present = FORBIDDEN.filter((t) => tools.includes(t));
  check("no tool can start a run or open a gate",
    present.length === 0,
    present.join(", ") || "a gate is opened by a human, or it is not opened");
  check(
    "every tool S6 names is present, by name",
    EXPECTED.every((t) => tools.includes(t)),
    EXPECTED.filter((t) => !tools.includes(t)).join(", ") || `all ${EXPECTED.length}`,
  );

  /* --- 2b. the PROMPT surface ---------------------------------------------
     A prompt is a message template, so it executes nothing and cannot reach
     the database. What it CAN do is tell a model which order to work in, and
     that order is the product: `karant_check_coverage` runs before retrieval
     because a system that searches first and checks second will always find a
     reason to answer. A prompt that dropped that step would look identical
     from the outside and quietly undo the gate.

     Asserted as a SET, for the same reason the tools are: a renamed or
     vanished prompt changes the count by zero, and the person who lost their
     `/karant:answer_from_corpus` will conclude the server is broken rather
     than that somebody edited it.
  */
  const EXPECTED_PROMPTS = [
    "answer_from_corpus",
    "what_is_missing",
    "prior_decision",
    "trace_requirement",
    "test_status",
    "orient_project",
  ];

  const promptList = await rpc("prompts/list");
  const prompts = ((promptList.result as { prompts?: { name: string }[] })?.prompts ?? [])
    .map((x) => x.name);

  check("prompts/list returns exactly the expected prompts",
    prompts.length === EXPECTED_PROMPTS.length, `${prompts.length}: ${prompts.join(", ")}`);
  check("...and nothing this suite has never heard of",
    prompts.filter((x) => !EXPECTED_PROMPTS.includes(x)).length === 0,
    prompts.filter((x) => !EXPECTED_PROMPTS.includes(x)).join(", ") || "no strangers");
  check("every prompt is present, by name",
    EXPECTED_PROMPTS.every((x) => prompts.includes(x)),
    EXPECTED_PROMPTS.filter((x) => !prompts.includes(x)).join(", ")
      || `all ${EXPECTED_PROMPTS.length}`);

  /*
    A prompt cannot open a gate because no TOOL can — but a prompt that ASKS for
    one would ship instructions telling a model to reach for something that does
    not exist, and the first person to read the failure would file it as a bug
    against the server rather than as the refusal it is.
  */
  const promptBodies: string[] = [];
  for (const name of prompts) {
    const got = await rpc("prompts/get", {
      name,
      /* Both argument names used across the six. Extra arguments are ignored;
         a missing REQUIRED one is an error, which is why both are always sent. */
      arguments: { question: "probe", project: "probe", run: "probe" },
    });
    const msgs = (got.result as { messages?: { content?: { text?: string } }[] })?.messages ?? [];
    const body = msgs.map((m) => m.content?.text ?? "").join("\n");
    check(`prompts/get ${name} returns a message`, body.length > 0, `${body.length} chars`);
    promptBodies.push(body);
  }

  const asksForForbidden = FORBIDDEN.filter((t) => promptBodies.some((b) => b.includes(t)));
  check("no prompt asks for a tool that could start a run or open a gate",
    asksForForbidden.length === 0,
    asksForForbidden.join(", ") || "a gate is opened by a human, or it is not opened");

  /*
    THE GATE IS NAMED IN THE PROMPTS THAT ANSWER.

    Not in all six — `prior_decision` and `test_status` do not retrieve passages
    and would be worse for a step that does not apply to them. But a prompt that
    produces an ANSWER and never mentions the gate has quietly re-ordered the
    contract, and this is the check that argues about it.
  */
  for (const name of ["answer_from_corpus", "what_is_missing"]) {
    const i = prompts.indexOf(name);
    check(`${name} calls the coverage gate first`,
      i >= 0 && promptBodies[i].includes("karant_check_coverage"),
      i < 0 ? "prompt missing" : "names karant_check_coverage");
  }

  /* --- 3. each tool answers ------------------------------------------------ */
  /*
    Arguments are the least a tool will accept. The assertion is NOT that a tool
    returns data — an empty corpus or a token with no grants legitimately returns
    none. It is that the tool ANSWERS: no crash, no hang, no unhandled rejection.
    A tool that errors is reported with its message rather than counted as a
    pass, because "responds correctly" is the box.
  */
  const whoami = await rpc("tools/call", { name: "karant_whoami", arguments: {} });
  const whoText = textOf(whoami.result);

  /*
    WHO THE SERVER IS lands here, and it decides whether the rest means anything.
    A management token is not a user, so every RLS policy sees no `auth.uid()`
    and each tool answers honestly with nothing. That is the tools working and
    the CONFIGURATION being wrong, and the two must not be confused.
  */
  /*
    `whoami` must have SUCCEEDED, not merely answered.

    The first version tested the text for words like "anon" — so a token that
    failed at PostgREST produced an error string, matched nothing, and was read
    as a signed-in user. The write below was then attempted with a token that had
    never authenticated. It was refused by argument validation before reaching
    the database, which is luck rather than design.
  */
  const authenticated =
    !isError(whoami.result) &&
    !whoami.error &&
    !looksManagement &&
    !/anon|not signed in|no user|null/i.test(whoText);

  const projects = await rpc("tools/call", { name: "karant_list_projects", arguments: {} });

  /* A project id, when one is visible, so the rest are called with real input. */
  const idMatch = textOf(projects.result).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  const projectId = idMatch?.[0] ?? "00000000-0000-4000-8000-000000000000";

  /*
    A document id that actually exists, found by searching the project rather
    than invented. `karant_search` reports the documents it matched, so one hop
    gives the id `karant_get_document` needs.
  */
  const probe = await rpc("tools/call", {
    name: "karant_search",
    arguments: { project_ids: [projectId], query: "ระบบ" }, // guard-allow:no-thai-in-ui — a corpus term
  });
  const docMatch = textOf(probe.result).match(/document_id[^0-9a-f]*([0-9a-f-]{36})/i)
    ?? textOf(probe.result).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  const documentId = docMatch?.[1] ?? docMatch?.[0] ?? "00000000-0000-4000-8000-000000000000";

  /*
    TWO STANDARDS, NAMED SEPARATELY, because they fail for different reasons and
    the box only cares about the second.

      REACHED  — the tool exists and answered over the wire. Proves transport.
      CORRECT  — it answered WITHOUT reporting an error. Proves the tool.

    The first version of this file applied one standard to `karant_whoami` and a
    weaker one to the rest, so four tools "passed" while returning
    `Expected 3 parts in JWT; got 1`. A check that grades the same failure two
    ways reports whichever number is more flattering.
  */
  const calls = [
    ["karant_whoami", {}],
    ["karant_list_projects", {}],
    ["karant_check_coverage", { project_id: projectId, needs_commercial: true }],
    ["karant_search", { project_ids: [projectId], query: "ระบบ" }], // guard-allow:no-thai-in-ui — a corpus term
    ["karant_get_decisions", { project_id: projectId }],
    /*
      A REAL document id, taken from the search results above. The first version
      passed an all-zero UUID and the tool answered `Cannot coerce the result to
      a single JSON object` — PostgREST's phrasing for "no rows" leaking through
      a `.single()`. That is a fault in the check, not the tool: asking for a
      document that does not exist proves nothing about a tool whose job is to
      return one that does.
    */
    ["karant_get_document", { document_id: documentId }],
    ["karant_list_pending_decisions", {}],
  ] as const;

  const results: { name: string; reached: boolean; correct: boolean; detail: string }[] = [];
  for (const [name, args] of calls) {
    const r =
      name === "karant_whoami" ? whoami
      : name === "karant_list_projects" ? projects
      : await rpc("tools/call", { name, arguments: args });
    const detail = (textOf(r.result) || JSON.stringify(r.error) || "").replace(/\s+/g, " ").slice(0, 110);
    results.push({ name, reached: !r.error, correct: !r.error && !isError(r.result), detail });
  }

  check(
    `all ${results.length} read-only tools were REACHED over the wire`,
    results.every((r) => r.reached),
    results.filter((r) => !r.reached).map((r) => r.name).join(", ") || `${results.length} of ${results.length}`,
  );

  for (const r of results) {
    check(`${r.name} answers without reporting an error`, r.correct, r.detail);
  }

  /*
    `karant_add_note` WRITES. It is called only when the token is a real user,
    because with a management token it would fail for the wrong reason and prove
    nothing — and because a check that writes to a corpus on every run is a check
    people learn to skip.
  */
  if (!allowWrite) {
    console.log(
      "  \x1b[33mSKIP\x1b[0m  karant_add_note — it WRITES to a real project, so it is opt-in.\n" +
      "        Re-run with --write to exercise it. The note is deleted afterwards.",
    );
  } else if (!authenticated) {
    console.log(
      "  \x1b[33mSKIP\x1b[0m  karant_add_note — --write was passed, but the token is not a\n" +
      "        signed-in user, so the write would fail for the wrong reason and prove\n" +
      "        nothing. See mcp/README.md section 3.",
    );
  } else {
    const note = await rpc("tools/call", {
      name: "karant_add_note",
      arguments: {
        project_id: projectId,
        subject: NOTE_SUBJECT,
        body: "Written by scripts/s6-mcp-checks.mts — a connectivity check, not corpus content.",
      },
    });
    /*
      The SAME standard as the other six. The first version asked only whether
      this tool answered, so `permission denied for table chunks` — a tool that
      has never once worked — was recorded as a pass.
    */
    check("karant_add_note answers without reporting an error",
      !note.error && !isError(note.result),
      (textOf(note.result) || JSON.stringify(note.error)).replace(/\s+/g, " ").slice(0, 120));

    /*
      WRITTEN, THEN REMOVED, AND THE REMOVAL IS REPORTED EITHER WAY.

      A check that leaves rows behind is a check people stop running. The id is
      read back out of the tool's own reply rather than guessed, so a change in
      that reply surfaces as "could not clean up" rather than as silent litter.

      The MCP server has no delete tool — `tools/list` is asserted as a SET and
      none of them removes anything, which is correct: an AI client should not be
      handed a way to delete a client's documents. So cleanup goes through
      `DIRECT_URL`, the same door `rls-test` and the clearance checks use.

      That connection is the `postgres` role and therefore bypasses RLS. It is
      acceptable HERE and would not be in `src/`: the only row it touches is one
      this script created seconds earlier, by id, and the alternative is a test
      that quietly grows the corpus every time it runs.
    */
    const wrote = textOf(note.result).match(/document_id:\s*([0-9a-f-]{36})/i)?.[1];
    if (!wrote) {
      console.log("  \x1b[33m      the reply carried no document_id — nothing could be cleaned up\x1b[0m");
    } else {
      try {
        const { default: pg } = await import("pg");
        const db = new pg.Client({ connectionString: process.env.DIRECT_URL });
        await db.connect();
        const del = await db.query("delete from documents where id = $1 returning id", [wrote]);
        await db.end();
        check(
          "the note this check wrote is deleted again",
          del.rowCount === 1,
          del.rowCount === 1 ? `${wrote} removed, chunks cascaded` : "the row was not found",
        );
      } catch (err) {
        fail++;
        console.log(
          `  \x1b[31mFAIL\x1b[0m  the note this check wrote could NOT be deleted  —  ` +
          `${err instanceof Error ? err.message : String(err)}\n` +
          `        It is still there: document_id ${wrote}\n` +
          `          delete from documents where id = '${wrote}';`,
        );
      }
    }
  }

  if (!authenticated) {
    console.log(
      "\n  \x1b[33mEvery tool was reached and answered. They answered as NOBODY.\x1b[0m\n" +
      "  Every RLS policy resolves `auth.uid()` to null, so empty results here are the\n" +
      "  database being correct, not the server being broken. This run proves the\n" +
      "  transport and the tool surface — it does NOT prove the clearance ladder.",
    );
  }
} catch (err) {
  fail++;
  console.log(`  \x1b[31mFAIL\x1b[0m  the run did not complete  —  ${err instanceof Error ? err.message : String(err)}`);
} finally {
  child.stdin.end();
  child.kill();
}

if (stderr.trim() && !/ready \(stdio\)/.test(stderr.trim())) {
  console.log(`\n  server stderr:\n${stderr.trim().split("\n").map((l) => `    ${l}`).join("\n")}`);
}

console.log("");
exitCode = summary({ name: "mcp-checks", passed: pass, failed: fail, exit: false });
process.exit(exitCode);
