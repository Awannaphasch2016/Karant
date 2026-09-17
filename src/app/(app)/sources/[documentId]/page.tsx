import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveAnchor, highlightCapability, type ResolvedAnchor } from "@/lib/answer/anchor";
import { PageView } from "./PageView";
import { getT, type Translate } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * Where a citation LANDS.
 *
 * ---------------------------------------------------------------------------
 * THE POINT OF THE PAGE
 * ---------------------------------------------------------------------------
 *
 * `CLAUDE.md`: *every answer resolves to a page, clause or cell in a real file —
 * or names the file that is missing. That behaviour is not a feature. It is the
 * product.* This is the second half of that sentence made clickable. An answer
 * cites a passage; this shows the passage where it lives.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT WILL AND WILL NOT CLAIM
 * ---------------------------------------------------------------------------
 *
 * Different sources support different precision, and the page says which rather
 * than rendering everything as though it were equal:
 *
 *   text-layer PDF   the page, rendered, with the cited span highlighted
 *   spreadsheet      the record — sheet, header path, label, fields
 *   scanned page     the page NUMBER, and an explicit statement that no
 *                    coordinates exist. All 82 OCR chunks carry
 *                    `has_bbox: false`, because no vision model on this route
 *                    returns them
 *   image            the caption, and never a quotation
 *
 * A chunk with `citable = false` is shown with that stated plainly. Such a
 * passage may inform an answer and may never be quoted — the distinction is
 * invisible unless something says it out loud, and this is the page where a
 * reader would otherwise assume the text is verbatim.
 *
 * There is no role check here. RLS is the boundary: a document outside the
 * caller's clearance returns zero rows and this page 404s, exactly as it would
 * for a document that does not exist.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* Anchor kinds. An unlisted one prints raw — a new kind is a pipeline change. */
const KINDS = new Set(["pdf_text", "pdf_ocr", "xlsx", "ooxml_docx", "image", "plain"]);
const kindLabel = (t: Translate, kind: string) =>
  KINDS.has(kind) ? t(`source.kind.${kind}`) : kind;

/**
 * What the page tells the reader it has drawn.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS TAKES THE QUOTE AND NOT JUST THE CAPABILITY
 * ---------------------------------------------------------------------------
 *
 * It used to be a lookup on `highlightCapability()` alone, and it said
 * *"The exact cited span is highlighted"* over a Table of Contents with EVERY
 * line highlighted. Caught by looking at the screen, 2026-08-03.
 *
 * `span` is a statement about what the ANCHOR can support — this chunk stores
 * character offsets, so a span is locatable. It is not a statement about what
 * was drawn. With no quoted span named, the whole cited passage is highlighted,
 * and on a contents page that passage is the page.
 *
 * Claiming character precision while showing passage precision is the same
 * class of error as reporting absence of a clause as absence of an obligation:
 * the output is confident, plausible, and wrong about how much it knows.
 */
function capabilityNote(t: Translate, capability: string, hasQuote: boolean): string {
  switch (capability) {
    case "span":
      return t(hasQuote ? "source.capability.spanQuoted" : "source.capability.spanWhole");
    case "box":
      return t("source.capability.box");
    case "record":
      return t("source.capability.record");
    case "page":
      return t("source.capability.page");
    default:
      return t("source.capability.document");
  }
}

function ChunkSummary({ r, text, t }: { r: ResolvedAnchor; text: string; t: Translate }) {
  if (r.kind === "xlsx") {
    return (
      <div>
        <p className="text-sm">
          <span className="k-muted">{t("source.sheet")}</span>{" "}
          <span lang="th">{r.sheet || "—"}</span>
          {r.record && (
            <>
              {" · "}
              <span className="k-muted">{t("source.record")}</span> <span lang="th">{r.record}</span>
            </>
          )}
        </p>
        {r.headerPath.length > 0 && (
          <p className="text-sm k-muted" lang="th">{r.headerPath.join(" › ")}</p>
        )}
        {r.fields.length > 0 && (
          <dl className="mt-2 grid grid-cols-[minmax(0,12rem)_1fr] gap-x-4 gap-y-1 text-sm">
            {r.fields.slice(0, 12).map((f, i) => (
              <div key={i} className="contents">
                <dt className="k-muted break-words" lang="th">{f.label}</dt>
                <dd className="break-words" lang="th">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="k-mono text-xs k-muted mt-2">
          {r.sheet}!{r.cellRange}
        </p>
      </div>
    );
  }

  if (r.kind === "image") {
    return (
      <p className="text-sm">
        {r.caption ? (
          <span lang="th">{r.caption}</span>
        ) : (
          <span className="k-muted">{t("source.noCaption")}</span>
        )}
      </p>
    );
  }

  return (
    <p className="text-sm whitespace-pre-wrap break-words" lang="th">
      {text.slice(0, 600)}
      {text.length > 600 ? "…" : ""}
    </p>
  );
}

export default async function SourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ documentId: string }>;
  searchParams: Promise<{ chunk?: string; q?: string }>;
}) {
  const { documentId } = await params;
  const { chunk: chunkParam, q } = await searchParams;
  if (!UUID.test(documentId)) notFound();

  const supabase = await createClient();
  const t = await getT();

  const { data: doc } = await supabase
    .from("documents")
    .select("id, filename, mime, doc_type, status, page_count, has_text_layer, thai_glyph_corrupt, project_id, storage_key")
    .eq("id", documentId)
    .maybeSingle();

  /* Zero rows is both "no such document" and "not yours". Deliberately one answer. */
  if (!doc) notFound();

  const { data: rows } = await supabase
    .from("chunks")
    .select("id, ordinal, anchor_kind, anchor, page_index, citable, quality_flag, text")
    .eq("document_id", documentId)
    .order("ordinal", { ascending: true })
    .limit(400);

  const chunks = (rows ?? []).map((c) => ({
    ...c,
    resolved: resolveAnchor(c.anchor_kind ?? "", c.anchor, c.text ?? ""),
  }));

  const selectedId = chunkParam && /^\d+$/.test(chunkParam) ? Number(chunkParam) : null;
  const selected = selectedId !== null ? chunks.find((c) => Number(c.id) === selectedId) ?? null : null;

  return (
    <main className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 w-full">
      <p className="text-sm k-muted mb-2">
        <Link href={`/projects/${doc.project_id}`} className="underline">
          {t("source.back")}
        </Link>
      </p>

      <h1 className="text-xl sm:text-2xl font-bold break-words" lang="th">{doc.filename}</h1>

      <p className="text-sm k-muted mt-1 max-w-2xl">
        {t("source.meta", {
          docType: doc.doc_type ?? t("source.unclassified"),
          pages: doc.page_count ?? 0,
          chunks: chunks.length,
        })}
        {doc.has_text_layer === false && t("source.noTextLayer")}
      </p>

      {doc.thai_glyph_corrupt && (
        <p className="k-chip k-chip-stale mt-3 inline-block">{t("source.glyphCorrupt")}</p>
      )}

      {!doc.storage_key && (
        <p className="k-muted text-sm mt-3">{t("source.manualEntry")}</p>
      )}

      {selected && (
        <section className="k-card mt-6 p-4">
          <h2 className="font-semibold">
            {t("source.citedPassage")}
            <span className="k-muted font-normal">
              {" "}— {kindLabel(t, selected.resolved.kind)}
              {selected.page_index !== null &&
                t("source.page", { page: (selected.page_index ?? 0) + 1 })}
            </span>
          </h2>

          <p className="text-sm k-muted mt-1">
            {capabilityNote(t, highlightCapability(selected.resolved), Boolean(q))}
          </p>

          {selected.citable === false && (
            <p className="k-chip k-chip-stale mt-3 inline-block">{t("source.neverQuoted")}</p>
          )}

          {q && (
            <blockquote className="mt-3 border-l-2 pl-3 text-sm" lang="th">{q}</blockquote>
          )}

          <div className="mt-4">
            {selected.resolved.kind === "pdf_text" && doc.storage_key ? (
              <PageView
                documentId={doc.id}
                pageIndex={selected.resolved.pageIndex}
                charStart={selected.resolved.charStart}
                charEnd={selected.resolved.charEnd}
                quote={q ?? null}
              />
            ) : (
              <ChunkSummary r={selected.resolved} text={selected.text ?? ""} t={t} />
            )}
          </div>
        </section>
      )}

      <h2 className="font-semibold mt-8 mb-2">
        {selected ? t("source.everyPassage") : t("source.indexedPassages")}
      </h2>

      {chunks.length === 0 ? (
        <p className="k-muted text-sm max-w-2xl">{t("source.nothingIndexed")}</p>
      ) : (
        <ul className="space-y-3">
          {chunks.map((c) => (
            <li key={c.id} className="k-card p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="k-chip k-chip-quiet">{kindLabel(t, c.resolved.kind)}</span>
                {c.page_index !== null && (
                  <span className="k-muted">
                    {t("source.pageLabel", { page: (c.page_index ?? 0) + 1 })}
                  </span>
                )}
                {c.citable === false && (
                  <span className="k-chip k-chip-stale">{t("source.notQuotable")}</span>
                )}
                {c.quality_flag && <span className="k-chip k-chip-stale">{c.quality_flag}</span>}
                <Link
                  href={`/sources/${doc.id}?chunk=${c.id}`}
                  className="ml-auto underline"
                >
                  {t("source.showIt")}
                </Link>
              </div>
              <div className="mt-2">
                <ChunkSummary r={c.resolved} text={c.text ?? ""} t={t} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
