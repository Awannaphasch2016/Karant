import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ChunksHelp, WaitingHelp } from "./ChunksHelp";
import { DeleteDocumentButton } from "./DeleteDocumentButton";
import { ProcessPendingButton } from "./ProcessPendingButton";
import { RecalibrateButton } from "./RecalibrateButton";
import { RecalibrateDocumentButton } from "./RecalibrateDocumentButton";
import { DocumentSearch } from "./DocumentSearch";
import { getT, getLocale } from "@/lib/i18n/dictionary";
import { INDEXED_SCAN, type DocumentHealth, type ProblemDocument } from "./document-health";

/**
 * One project's documents: how many can be searched, what went wrong, and every
 * file in it.
 *
 * ---------------------------------------------------------------------------
 * PLAIN FIRST, DETAIL ON DEMAND — redesigned 2026-09-15
 * ---------------------------------------------------------------------------
 *
 * The tab opened on a card titled with a pipeline reason and its raw code
 * (`commercial_documents_not_ready`), three stat labels in capitals, two
 * maintenance buttons, and a table whose every row carried two stacked buttons.
 * A person arriving to find out "can I use this project yet" had to translate
 * all of it. Now it reads top to bottom as the answer:
 *
 *   1. how many documents are ready to search, as a sentence and a bar;
 *   2. what needs a person — failed files and files that produced no text —
 *      each with its fix beside it, counted across the WHOLE project;
 *   3. the table, with a row's actions folded behind one control;
 *   4. the index tools, folded away, because nothing tells the page when they
 *      are needed.
 *
 * What did NOT get simplified away: a scanned page is still marked, unquotable
 * passages are still counted, and another client's material is still named on
 * the row. Those are the product, not detail.
 *
 * DROPPED ON PURPOSE, so nobody restores them by accident: the Size column (a
 * file's bytes say nothing about its text — CLAUDE.md measured a 300 KB .docx
 * holding 428 characters), the raw coverage reason code, and the per-page
 * "processing / failed / no text" chips, which counted thirty rows and are now
 * the project-wide "Needs attention" list.
 *
 * ---------------------------------------------------------------------------
 * WHY EVERY DOCUMENT IS LISTED, INCLUDING THE ONES THAT WENT WRONG
 * ---------------------------------------------------------------------------
 *
 * A document that failed extraction, or is still pending, or produced zero
 * passages, is INVISIBLE to search — and a user who uploaded it has no way to
 * know that from anywhere else in the product. Showing only the healthy ones
 * would make the corpus look complete while it is not, which is the same class
 * of error as reporting absence of a clause as absence of an obligation.
 */

/**
 * Documents per page.
 *
 * Paged rather than capped: a hard limit silently hides documents, and a
 * document nobody can see is indistinguishable from one that was never
 * uploaded — which is the confusion this page exists to remove.
 */
const PAGE_SIZE = 30;

/*
  KEYS, NOT LABELS. A `status` column value is data and stays English; the word
  a person reads for it is interface, and the two part company the moment the
  reader picks Thai. An unknown status still prints its raw value — that is a
  pipeline state nobody has named yet, and inventing a translation for it would
  hide the fact.
*/
const STATUS: Record<string, { labelKey: string; chip: string; noteKey?: string }> = {
  pending:    { labelKey: "project.status.pending",    chip: "k-chip-quiet", noteKey: "project.status.pendingNote" },
  extracting: { labelKey: "project.status.extracting", chip: "k-chip-ink",   noteKey: "project.status.extractingNote" },
  extracted:  { labelKey: "project.status.extracted",  chip: "k-chip-ink" },
  captioning: { labelKey: "project.status.captioning", chip: "k-chip-ink" },
  chunked:    { labelKey: "project.status.chunked",    chip: "k-chip-ink",   noteKey: "project.status.chunkedNote" },
  embedded:   { labelKey: "project.status.embedded",   chip: "k-chip-verify" },
  failed:     { labelKey: "project.status.failed",     chip: "k-chip-crit" },
  skipped_duplicate: { labelKey: "project.status.skippedDuplicate", chip: "k-chip-quiet", noteKey: "project.status.skippedDuplicateNote" },
};

/* `check_coverage`'s reason codes that have a sentence. Any other prints RAW. */
const COVERAGE_REASON_KEYS = new Set([
  "no_documents",
  "no_commercial_documents_uploaded",
  "commercial_documents_not_ready",
  "ok",
]);

type DocRow = {
  id: string;
  filename: string;
  doc_type: string | null;
  status: string;
  page_count: number | null;
  has_text_layer: boolean | null;
  last_error: string | null;
};

export async function DocumentsTab({
  id,
  health,
  pageParam,
  qParam,
}: {
  id: string;
  health: DocumentHealth;
  pageParam?: string;
  qParam?: string;
}) {
  /*
    Trimmed and bounded. The value goes into a LIKE pattern, and an unbounded
    filter string is a query nobody asked for.
  */
  const query = (qParam ?? "").trim().slice(0, 120);
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = await createClient();
  const t = await getT();
  const locale = await getLocale();

  /*
    THE PAGER MUST CARRY THE FILTER. `?page=2` alone dropped `q`, so paging
    through a filtered list silently widened it back to every document — the
    second page answered a different question from the first.
  */
  const pageHref = (n: number) =>
    `?tab=documents${query ? `&q=${encodeURIComponent(query)}` : ""}&page=${n}`;

  /*
    The filter is applied in SQL, over the WHOLE project — not to the thirty rows
    this page happens to hold. `%` and `_` are escaped: they are LIKE wildcards,
    and every filename in this corpus contains an underscore.

    Ordered oldest first so a document's number is STABLE — newest-first would
    renumber every row each time something is uploaded, and "#7" in a
    conversation would stop meaning anything an hour later.
  */
  const COLUMNS = "id, filename, doc_type, status, page_count, has_text_layer, last_error";
  let docsQuery = supabase
    .from("documents")
    .select(COLUMNS, { count: "exact" })
    .eq("project_id", id);
  if (query) docsQuery = docsQuery.ilike("filename", `%${query.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
  const { data: docs, count: docCount } = await docsQuery
    .order("created_at", { ascending: true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const documents: DocRow[] = (docs ?? []).map((d) => ({
    id: d.id,
    filename: d.filename,
    doc_type: d.doc_type,
    status: d.status,
    page_count: d.page_count,
    has_text_layer: d.has_text_layer,
    last_error: d.last_error,
  }));

  /*
    WHAT THE PRE-UPLOAD GATES FOUND, for the documents on this page, and the
    names of their types as the client would say them.

    S6 requires a cross-client conflict to be "flagged as a conflict, never
    silently resolved". A row in `document_findings` that nothing renders is not
    a flag — it is a log entry with better storage.
  */
  const types = [...new Set(documents.map((d) => d.doc_type).filter((x): x is string => Boolean(x)))];
  const [{ data: findingRows }, { data: labelRows }] = await Promise.all([
    documents.length
      ? supabase
          .from("document_findings")
          .select("document_id, kind, sample, occurrences, advice")
          .in("document_id", documents.map((d) => d.id))
      : Promise.resolve({ data: [] as { document_id: string; kind: string; sample: string; occurrences: number; advice: string | null }[] }),
    types.length
      ? supabase.from("doc_type_labels").select("doc_type, label_en, label_th").in("doc_type", types)
      : Promise.resolve({ data: [] as { doc_type: string; label_en: string; label_th: string | null }[] }),
  ]);

  const findingsByDoc = new Map<string, { kind: string; sample: string; occurrences: number; advice: string | null }[]>();
  for (const f of findingRows ?? []) {
    findingsByDoc.set(f.document_id, [
      ...(findingsByDoc.get(f.document_id) ?? []),
      { kind: f.kind, sample: f.sample, occurrences: f.occurrences, advice: f.advice },
    ]);
  }
  /* A type with no label row prints its key: an unnamed type is a data gap, not a wording one. */
  const typeLabel = new Map<string, string>();
  for (const l of labelRows ?? []) {
    typeLabel.set(l.doc_type, locale === "th" && l.label_th ? l.label_th : l.label_en);
  }

  const totalDocuments = docCount ?? documents.length;
  const pageCount = Math.max(1, Math.ceil(totalDocuments / PAGE_SIZE));
  const firstNumber = (page - 1) * PAGE_SIZE + 1;
  const cov = health.coverage;
  const failedNames = new Set(health.failed.map((f) => f.filename));
  const problems: { doc: ProblemDocument; kind: "failed" | "noText" }[] = [
    ...health.failed.map((doc) => ({ doc, kind: "failed" as const })),
    ...health.noText.map((doc) => ({ doc, kind: "noText" as const })),
  ];

  return (
    <div>
      {/* --- 1 · how much of this project can be searched --------------------- */}
      <section className="k-card p-4 sm:p-5 mb-6" aria-labelledby="docs-health-title">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0 flex-1 max-w-2xl">
            <h2 id="docs-health-title" className="font-bold text-base k-tabular">
              {!cov && health.errors.length > 0
                ? t("project.health.readError")
                : !cov || cov.docsTotal === 0
                  ? t("project.coverage.no_documents")
                  : t("project.health.summary", { ready: cov.docsEmbedded, total: cov.docsTotal })}
            </h2>
            {health.errors.length > 0 && (
              <p role="status" className="text-xs mt-1 break-words" style={{ color: "var(--crit)" }}>
                {health.errors.join("; ")}
              </p>
            )}
            {/* Decorative: the heading already says the figure. */}
            {cov && cov.docsTotal > 0 && (
              <div className="k-meter mt-2" aria-hidden="true">
                <div className="k-meter-fill" style={{ width: `${Math.round((cov.docsEmbedded / cov.docsTotal) * 100)}%` }} />
              </div>
            )}
            {cov && cov.docsTotal > 0 && (
              <p className="text-sm mt-3">
                {COVERAGE_REASON_KEYS.has(cov.reason) ? t(`project.coverage.${cov.reason}`) : cov.reason}
              </p>
            )}
            {cov && cov.criticalTotal > 0 && (
              <p className="k-muted text-xs mt-1 k-tabular">
                {t("project.health.commercial", { ready: cov.criticalEmbedded, total: cov.criticalTotal })}
              </p>
            )}
            {health.totalChunks > 0 && (
              <p className="k-muted text-xs mt-1 k-tabular">
                {t("project.health.passages", { count: health.totalChunks.toLocaleString("en-GB") })}
              </p>
            )}
          </div>
          {/*
            THE UPLOAD LINK CARRIES THE PROJECT, so the page that owns the picker
            can preselect the project the person is standing in.
          */}
          <Link href={`/upload?project=${id}`} className="k-btn text-sm px-4 py-2 shrink-0">
            {t("project.addDocuments")}
          </Link>
        </div>

        {/*
          The list behind "still processing". Without it the sentence names a
          state and gives no way to act on it. `missingFiles` is check_coverage's
          own list, so it covers the whole project rather than this page.
        */}
        {cov && !cov.ready && cov.missingFiles.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-medium mb-1.5">
              {t("project.attention.commercialWaiting")} <WaitingHelp />
            </p>
            {/*
              `missing_files` is every commercial document not yet embedded —
              FAILED ones included (0002). A failed file will never finish, so it
              is marked, and its fix is in "Needs attention" below.
            */}
            <ul className="space-y-1">
              {cov.missingFiles.map((f, i) => (
                <li key={`${i}-${f}`} className="text-sm flex items-baseline gap-2 flex-wrap">
                  {failedNames.has(f) && <span className="k-chip k-chip-crit shrink-0">{t("project.status.failed")}</span>}
                  <span className="break-all" lang="th">{f}</span>
                </li>
              ))}
            </ul>
            {/*
              Reporting absence of a clause as absence of an obligation is the
              worst output this product can produce. So a project that is not
              ready says what that means for answers, on the page, every time.
            */}
            <p className="k-muted text-xs mt-3">{t("project.notReadyNote")}</p>
          </div>
        )}

        {/*
          ALWAYS MOUNTED. It renders nothing while nothing is pending, and once it
          has something to say it keeps saying it: inside a conditional, a
          successful run removed the backlog, unmounted the button and took the
          confirmation with it, so the work vanished with no evidence it happened.
        */}
        <ProcessPendingButton projectId={id} pending={health.processing} />
      </section>

      {/* --- 2 · what needs a person ---------------------------------------- */}
      {problems.length > 0 && (
        <section
          id="attention"
          className="k-card mb-6 scroll-mt-4"
          style={{ borderLeft: "3px solid var(--stale)" }}
          aria-labelledby="attention-title"
        >
          <h2 id="attention-title" className="font-bold text-base px-4 sm:px-5 pt-4">
            {t("project.attention.title", { count: health.needsAttention })}
          </h2>
          <ul className="mt-2">
            {problems.map(({ doc, kind }) => (
              <li
                key={`${kind}-${doc.id}`}
                className="px-4 sm:px-5 py-3 flex items-start justify-between gap-3 flex-wrap"
                style={{ borderTop: "1px solid var(--line)" }}
              >
                <div className="min-w-0 flex-1">
                  <Link href={`/sources/${doc.id}`} className="text-sm underline break-all" lang="th">
                    {doc.filename}
                  </Link>
                  <p className="text-xs mt-1" style={{ color: kind === "failed" ? "var(--crit)" : "var(--stale-ink)" }}>
                    {kind === "failed" ? t("project.attention.failed") : t("project.attention.noText")}
                  </p>
                  {kind === "failed" && doc.lastError && (
                    <p className="k-muted text-xs mt-0.5 break-words">{doc.lastError.slice(0, 200)}</p>
                  )}
                  {doc.hasTextLayer === false && <p className="k-muted text-xs mt-0.5">{t("project.scanned")}</p>}
                </div>
                {/*
                  The fixes that can work. Re-check is NOT offered here: it embeds
                  passages that exist and re-runs the findings scan, and it never
                  re-extracts — so beside a file that failed or produced no text
                  it would report success and change nothing.
                */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <Link href={`/upload?project=${id}`} className="k-btn-ghost text-xs px-2 py-1">
                    {t("project.attention.replace")}
                  </Link>
                  <DeleteDocumentButton
                    documentId={doc.id}
                    projectId={id}
                    filename={doc.filename}
                    chunkCount={health.chunks.get(doc.id) ?? 0}
                  />
                </div>
              </li>
            ))}
          </ul>
          {(health.failedTotal > health.failed.length || health.noTextBounded) && (
            <div className="px-4 sm:px-5 pb-3 k-muted text-xs space-y-0.5">
              {health.failedTotal > health.failed.length && (
                <p>{t("project.attention.moreFailed", { shown: health.failed.length, total: health.failedTotal })}</p>
              )}
              {health.noTextBounded && <p>{t("project.attention.bounded", { count: INDEXED_SCAN })}</p>}
            </div>
          )}
        </section>
      )}

      {/* --- 3 · every document -------------------------------------------- */}
      <div className="flex items-end justify-between gap-3 flex-wrap mb-2">
        <h2 className="font-bold">
          {t("project.documents")}{" "}
          <span className="k-muted font-normal">({totalDocuments.toLocaleString("en-GB")})</span>
        </h2>
        <DocumentSearch total={totalDocuments} />
      </div>

      {documents.length === 0 ? (
        <div className="k-card p-6">
          <p className="font-medium text-sm mb-1 max-w-2xl">{t("project.emptyTitle")}</p>
          <p className="k-muted text-sm max-w-2xl">{t("project.emptyBody")}</p>
        </div>
      ) : (
        <div className="k-card k-scroll-x">
          <table className="w-full text-sm min-w-[40rem]">
            <thead>
              <tr className="k-muted text-xs">
                <th className="text-right px-2 sm:px-3 py-3 font-medium w-10">#</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("project.col.file")}</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("project.col.type")}</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("project.col.state")}</th>
                <th className="text-right px-3 sm:px-4 py-3 font-medium">{t("project.col.pages")}</th>
                <th className="text-right px-3 sm:px-4 py-3 font-medium whitespace-nowrap">
                  {t("project.col.chunks")} <ChunksHelp />
                </th>
                {/*
                  No header text. The column holds a folded set of verbs, and a
                  label above it would read as though the table were about them.
                */}
                <th className="px-2 sm:px-3 py-3 font-medium w-12">
                  <span className="sr-only">{t("project.col.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {documents.map((d, i) => {
                const st = STATUS[d.status];
                const total = health.chunks.get(d.id) ?? 0;
                const citable = health.citable.get(d.id) ?? 0;
                const findings = findingsByDoc.get(d.id) ?? [];
                return (
                  <tr key={d.id} style={{ borderTop: "1px solid var(--line)" }}>
                    {/*
                      Numbered from the page offset, ordered oldest first, so a
                      row's number does not move when something new is uploaded.
                    */}
                    <td className="px-2 sm:px-3 py-3 text-right k-tabular k-muted text-xs align-top">
                      {firstNumber + i}
                    </td>
                    <td className="px-3 sm:px-4 py-3 align-top">
                      {/*
                        The filename is the link, because "where did this come
                        from" is the question a citation provokes. Thai carries
                        lang="th": the corpus is Thai whatever the interface is.
                      */}
                      <Link href={`/sources/${d.id}`} className="break-all underline" lang="th">
                        {d.filename}
                      </Link>
                      {/*
                        A CONFLICT IS NAMED, NEVER RESOLVED FOR THE USER.
                        `foreign_client` is another client's material inside this
                        project — the case S6 calls a confidentiality event if it
                        goes unnoticed — and is styled apart from a secret, because
                        the decision differs: "should this be here at all" against
                        "this needs redacting before anyone sees it".
                      */}
                      {findings.length > 0 && (
                        <div className="mt-1.5 space-y-1">
                          {findings.map((f, j) => (
                            <div key={j} className="text-xs flex items-start gap-1.5 flex-wrap">
                              <span className={`k-chip ${f.kind === "foreign_client" ? "k-chip-crit" : "k-chip-stale"}`}>
                                {f.kind === "foreign_client" ? t("project.foreignClient") : f.kind.replace("secret_", "")}
                              </span>
                              <span className="k-mono break-all">{f.sample}</span>
                              <span className="k-muted">×{f.occurrences}</span>
                              {f.advice && <span className="k-muted basis-full">{f.advice}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                      {d.status === "failed" && d.last_error && (
                        <div className="text-xs mt-1" style={{ color: "var(--crit)" }}>
                          {d.last_error.slice(0, 160)}
                        </div>
                      )}
                      {d.has_text_layer === false && (
                        <div className="k-muted text-xs mt-1">{t("project.scanned")}</div>
                      )}
                    </td>
                    <td className="px-3 sm:px-4 py-3 align-top">
                      {d.doc_type ? (typeLabel.get(d.doc_type) ?? d.doc_type) : <span className="k-muted">—</span>}
                    </td>
                    <td className="px-3 sm:px-4 py-3 align-top">
                      <span className={`k-chip ${st?.chip ?? "k-chip-quiet"}`}>
                        {st ? t(st.labelKey) : d.status}
                      </span>
                      {/*
                        A chip alone says WHICH state, never whether it is a
                        resting place or a stop on the way. "Indexed" looks
                        finished and is not.
                      */}
                      {st?.noteKey && (
                        <div className="k-muted text-[11px] mt-1 max-w-[14rem]">{t(st.noteKey)}</div>
                      )}
                    </td>
                    <td className="px-3 sm:px-4 py-3 text-right k-tabular align-top">{d.page_count ?? "—"}</td>
                    <td className="px-3 sm:px-4 py-3 text-right k-tabular align-top">
                      {total === 0 ? (
                        <span style={{ color: "var(--crit)" }} title={t("project.zeroChunksTitle")}>0</span>
                      ) : (
                        <>
                          {total.toLocaleString("en-GB")}
                          {/*
                            Unquotable passages are transcriptions and captions:
                            they inform an answer and may never be quoted. A
                            single total would hide that entirely.
                          */}
                          {citable < total && (
                            <span className="k-muted text-xs block">
                              {t("project.unquotableCount", { count: total - citable })}
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-2 sm:px-3 py-2 text-right align-top">
                      <details className="k-rowmenu">
                        <summary aria-label={t("project.rowMenu.aria", { filename: d.filename })}>
                          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
                            <circle cx="3" cy="8" r="1.5" />
                            <circle cx="8" cy="8" r="1.5" />
                            <circle cx="13" cy="8" r="1.5" />
                          </svg>
                        </summary>
                        {/*
                          Per-row, because the project-wide re-check is bounded and
                          works in id order: the file someone just re-uploaded can
                          sit behind hundreds of passages they did not touch.
                        */}
                        <div className="flex flex-col items-end gap-1 mt-1 w-36 ml-auto">
                          <RecalibrateDocumentButton documentId={d.id} filename={d.filename} />
                          <DeleteDocumentButton
                            documentId={d.id}
                            projectId={id}
                            filename={d.filename}
                            chunkCount={total}
                          />
                        </div>
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* --- pager -------------------------------------------------------- */}
      {pageCount > 1 && (
        <nav
          className="flex items-center justify-between gap-3 flex-wrap mt-4"
          aria-label={t("project.pager.aria")}
        >
          <p className="k-muted text-xs k-tabular">
            {t("project.pager.range", {
              from: firstNumber.toLocaleString("en-GB"),
              to: Math.min(page * PAGE_SIZE, totalDocuments).toLocaleString("en-GB"),
              total: totalDocuments.toLocaleString("en-GB"),
            })}
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className="k-btn-ghost text-xs px-3 py-1.5">
                {t("project.pager.previous")}
              </Link>
            ) : (
              <span className="k-btn-ghost text-xs px-3 py-1.5 opacity-40">
                {t("project.pager.previous")}
              </span>
            )}
            <span className="k-muted text-xs k-tabular px-1">
              {t("project.pager.page", { page, total: pageCount })}
            </span>
            {page < pageCount ? (
              <Link href={pageHref(page + 1)} className="k-btn-ghost text-xs px-3 py-1.5">
                {t("project.pager.next")}
              </Link>
            ) : (
              <span className="k-btn-ghost text-xs px-3 py-1.5 opacity-40">
                {t("project.pager.next")}
              </span>
            )}
          </div>
        </nav>
      )}

      {/* --- 4 · index tools, folded away ---------------------------------
          Nothing tells this page when a re-check is due — it follows a
          re-upload or a model change made elsewhere — so it is one press away
          rather than on the first screen. */}
      <details className="k-card mt-8 p-4">
        <summary className="text-sm font-medium cursor-pointer">{t("project.tools.title")}</summary>
        <p className="k-muted text-sm mt-2 max-w-2xl">{t("project.tools.body")}</p>
        <div className="mt-3">
          <RecalibrateButton projectId={id} />
        </div>
      </details>
    </div>
  );
}
