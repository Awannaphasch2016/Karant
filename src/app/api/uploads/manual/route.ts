import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prepareChunkText } from "@/lib/ingest/normalise";
import { getT } from "@/lib/i18n/dictionary";

/**
 * POST /api/uploads/manual — knowledge that lives in no file.
 *
 * SPRINTS.md S2 item 5, and the acceptance criterion: "Manual entry creates a
 * `documents` row AND persists the body, skips extraction, and is searchable."
 *
 * The "and persists the body" is the part that is easy to get wrong. A
 * `documents` row on its own is a title with nothing behind it — it would show
 * in the project list, count towards coverage, and return nothing to any
 * search, because search reads `chunks`. So this writes both, in one
 * transaction, through `create_manual_document()` in migration 0013.
 *
 * ------------------------------------------------------------------------
 * WHY AN RPC AND NOT TWO INSERTS
 * ------------------------------------------------------------------------
 *
 * `chunks` has one policy — `sel` — and after 0012, one grant: SELECT. There is
 * no INSERT for anybody, deliberately. A chunk is what an answer CITES: the
 * verbatim Thai the product quotes plus an anchor into a real file. If a user
 * could write one, they could fabricate a passage and attribute it to a
 * government document, and every downstream citation check would pass because
 * the row genuinely exists.
 *
 * Two separate inserts would also not be atomic. A document with no chunk is
 * the failure above; a chunk with no document is an orphan citation.
 *
 * ------------------------------------------------------------------------
 * THE THAI WORK HAPPENS HERE, BECAUSE POSTGRES CANNOT DO IT
 * ------------------------------------------------------------------------
 *
 * Postgres has no Thai text-search configuration and no word segmenter. An
 * unsegmented Thai body becomes ONE lexeme and `ts_rank` returns 0 — no error,
 * no warning, and no way to notice except a search that finds nothing.
 * `prepareChunkText` runs `Intl.Segmenter('th')` and folds Thai numerals, and
 * the SQL function refuses a Thai body whose `text_seg` shows no sign of having
 * been through one.
 */

export const runtime = "nodejs";

const MAX_TITLE = 200;
const MAX_BODY = 100_000;
const MAX_TAGS = 20;

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

type ManualBody = {
  projectId?: unknown;
  title?: unknown;
  body?: unknown;
  tags?: unknown;
};

export async function POST(request: NextRequest) {
  const t = await getT();
  let input: ManualBody;
  try {
    input = await request.json();
  } catch {
    return bad(t("api.notJson"));
  }

  const projectId = typeof input.projectId === "string" ? input.projectId.trim() : "";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const rawBody = typeof input.body === "string" ? input.body : "";

  const tags = Array.isArray(input.tags)
    ? input.tags
        .filter((t): t is string => typeof t === "string")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, MAX_TAGS)
    : [];

  if (!projectId) return bad("projectId is required.");
  if (title.length < 2) return bad(t("api.subjectTooShort"));
  if (title.length > MAX_TITLE) return bad(`That subject is longer than ${MAX_TITLE} characters.`);
  if (!rawBody.trim()) return bad(t("api.bodyRequired"));
  if (rawBody.length > MAX_BODY) return bad(`That body is longer than ${MAX_BODY} characters.`);

  /*
    NFC once, here, before anything derived from the text is computed. Doing it
    later would mean the char_length assertion below compares a count taken from
    one form against a string stored in another.
  */
  const { text, textSeg, charLength } = prepareChunkText(rawBody);

  const supabase = await createClient();

  const { data, error } = await supabase.rpc("create_manual_document", {
    p_project_id: projectId,
    p_title: title,
    p_body: text,
    p_body_seg: textSeg,
    // Array.from().length, NOT String.length. The function compares this
    // against Postgres's char_length() and raises on disagreement — the
    // assertion CLAUDE.md requires at ingest, enforced at the boundary.
    p_char_length: charLength,
    p_tags: tags,
  });

  if (error) {
    // 42501 is the function's own refusal (not a member, project not visible,
    // agent principal). 22023 is a validation raise. Both carry a message
    // written for a person, so pass it through rather than replacing it.
    const status = error.code === "42501" ? 403 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({
    ok: true,
    documentId: data,
    // 'chunked', not 'embedded'. Nothing is left to extract, which is what
    // "skips extraction" means — but there is no embedding either, and claiming
    // one would make check_coverage() report a readiness the corpus lacks. The
    // lexical leg of search_chunks() works on text_seg immediately.
    status: "chunked",
    charLength,
    segmented: textSeg !== text,
  });
}
