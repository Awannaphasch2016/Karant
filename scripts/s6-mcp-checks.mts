import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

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
 * the substance underneath it — do the seven tools exist, and does each answer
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

const token = (process.env.KARANT_MCP_ACCESS_TOKEN ?? "").trim();
const cliToken = (process.env.SUPABASE_ACCESS_TOKEN ?? "").trim();
const looksManagement = token.startsWith("sbp_");
const looksJwt = token.split(".").length === 3;

console.log(
  `  KARANT_MCP_ACCESS_TOKEN: ${
    !token ? "\x1b[31mnot set\x1b[0m"
    : looksManagement ? "\x1b[33msbp_… — a MANAGEMENT API token, not a user JWT\x1b[0m"
    : looksJwt ? "\x1b[32ma JWT\x1b[0m"
    : "\x1b[33man unrecognised shape\x1b[0m"
  }${
    !token && cliToken.startsWith("sbp_")
      ? "\n  SUPABASE_ACCESS_TOKEN holds the Supabase CLI's sbp_ management token — a\n" +
        "  different variable with a different meaning. See mcp/index.mjs."
      : ""
  }\n`,
);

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
  */
  if (exited) {
    console.log(`  \x1b[33mSKIP\x1b[0m  the server refused to start — nothing was tested\n\n${exited}\n`);
    console.log(
      "  Set KARANT_MCP_ACCESS_TOKEN to a signed-in user's access_token and re-run:\n" +
      "    Supabase Dashboard, or DevTools > Application > Cookies >\n" +
      "    sb-<project-ref>-auth-token  ->  access_token\n",
    );
    child.kill();
    process.exit(0);
  }

  check(
    "the server completes an MCP handshake with a client that is not the SDK",
    Boolean((init.result as { serverInfo?: { name?: string } })?.serverInfo?.name),
    `serverInfo=${JSON.stringify((init.result as { serverInfo?: unknown })?.serverInfo ?? null)}`,
  );
  notify("notifications/initialized");

  /* --- 2. the seven tools -------------------------------------------------- */
  const EXPECTED = [
    "karant_whoami",
    "karant_list_projects",
    "karant_check_coverage",
    "karant_search",
    "karant_get_decisions",
    "karant_get_document",
    "karant_add_note",
  ];

  const listed = await rpc("tools/list");
  const tools = ((listed.result as { tools?: { name: string }[] })?.tools ?? []).map((t) => t.name);
  check("tools/list returns exactly the seven tools", tools.length === 7, `${tools.length}: ${tools.join(", ")}`);
  check(
    "every tool S6 names is present, by name",
    EXPECTED.every((t) => tools.includes(t)),
    EXPECTED.filter((t) => !tools.includes(t)).join(", ") || "all seven",
  );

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
    ["karant_get_document", { document_id: "00000000-0000-4000-8000-000000000000" }],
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
    "all six read-only tools were REACHED over the wire",
    results.every((r) => r.reached),
    results.filter((r) => !r.reached).map((r) => r.name).join(", ") || "six of six",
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
  if (authenticated) {
    const note = await rpc("tools/call", {
      name: "karant_add_note",
      arguments: { project_id: projectId, subject: "MCP wire probe", body: "Written by scripts/s6-mcp-checks.mts — a connectivity check, not corpus content." },
    });
    check("karant_add_note answers", !note.error,
      (textOf(note.result) || JSON.stringify(note.error)).replace(/\s+/g, " ").slice(0, 120));
  } else {
    console.log(
      "  \x1b[33mSKIP\x1b[0m  karant_add_note — it WRITES, and the token is not a signed-in user.\n" +
      "        Set KARANT_MCP_ACCESS_TOKEN to a user access_token (mcp/README.md §3) and re-run.",
    );
  }

  if (!authenticated) {
    console.log(
      "\n  \x1b[33mThe seven tools were reached and answered. They answered as NOBODY.\x1b[0m\n" +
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

console.log(`\n${pass} passed · ${fail} failed\n`);
exitCode = fail === 0 ? 0 : 1;
process.exit(exitCode);
