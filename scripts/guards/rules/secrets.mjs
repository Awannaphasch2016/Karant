/**
 * Secrets, and the routes that reach a database or a vendor.
 *
 * Section 1 of the original suite: nothing may import the service-role key, no
 * code may authenticate as a database role, no PDF may reach a vendor nobody
 * chose, and no connection string may sit behind a NEXT_PUBLIC_ name.
 */

import { grepRule } from "../lib/grep.mjs";

export function checkSecretsAndConnectionRoutes() {
  grepRule({
    id: "no-service-role",
    why: "The service-role key carries BYPASSRLS. Importing it under src/ or mcp/ turns every policy off, including the agent cage. PHASE-1.md §A.",
    scope: ["src/", "mcp/"],
    pattern: /service[_-]?role/i,
  });

  grepRule({
    id: "no-hyperdrive",
    why: "Hyperdrive authenticates as a database role, so it bypasses RLS entirely. PHASE-1.md §A.",
    scope: ["src/", "mcp/", "scripts/", "tools/", "supabase/", "package.json", "next.config.ts", "next.config.mjs", "wrangler.toml", "wrangler.jsonc"],
    pattern: /hyperdrive/i,
  });

  /*
    THE PDF PATH THAT PICKS ITS OWN VENDOR.

    Posting a PDF to OpenRouter's `/chat/completions` with no `engine` named runs
    `mistral-ocr` — on OpenRouter's OWN key, regardless of BYOK, billed to the
    OpenRouter account. One careless code path therefore sends NDA-bound Thai
    government scans through a vendor nobody chose, and it succeeds, so nothing
    reports it.

    `src/lib/ai/client.ts` speaks only `/v1/messages`. This makes that a property
    of the build rather than of one file's discipline: the endpoint cannot
    reappear anywhere without failing the guard.
  */
  grepRule({
    id: "no-chat-completions",
    why: "A PDF posted to /chat/completions with no engine runs mistral-ocr on OpenRouter's own key regardless of BYOK. Karant speaks only /v1/messages. PHASE-1.md §4.2.",
    scope: ["src/", "mcp/", "scripts/", "tools/"],
    pattern: /chat\/completions/,
  });

  grepRule({
    id: "no-public-connstring",
    why: "A connection string behind a NEXT_PUBLIC_ name is inlined into the client bundle by Next.js and is then public. PHASE-1.md §A.",
    scope: ["src/", "mcp/", "scripts/", "tools/", ".env", ".env.local", ".env.example", ".env.production", "next.config.ts", "next.config.mjs"],
    pattern: /NEXT_PUBLIC_[A-Z0-9_]*\s*[=:]\s*['"`]?\s*(postgres(ql)?:\/\/|.*(DB_URL|DATABASE_URL|POOLER))/i,
    strip: false,
  });
}
