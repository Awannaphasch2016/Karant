import { apiCtx, readJson } from "@/lib/api/ctx";
import { NextResponse } from "next/server";
import { ask, type AskInput } from "@/lib/answer/ask";

/**
 * POST /api/v1/ask — ask a question of a client's documents.
 *
 * The same operation the /ask form performs, bound to a bearer token. The
 * answer contract (gate → retrieve → generate → validate, three states,
 * unresolvable citations dropped) is in `src/lib/answer/answer.ts`; RLS and
 * `karant_search` decide what this caller may read. The route decides nothing.
 * A `kind: "error"` result answers 400; the three honest states answer 200.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<Partial<AskInput>>(request);
  if (!parsed.ok) return parsed.response;
  const b = parsed.body;

  const result = await ask(auth.ctx, {
    projectIds: Array.isArray(b.projectIds) ? b.projectIds.map(String) : [],
    question: String(b.question ?? ""),
    modelOverride: b.modelOverride ?? null,
    demo: Boolean(b.demo),
    language: b.language,
    attachments: Array.isArray(b.attachments) ? b.attachments : [],
  });
  return NextResponse.json(result, { status: result.kind === "error" ? 400 : 200 });
}
