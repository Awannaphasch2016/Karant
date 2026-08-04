import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ChunksHelp, WaitingHelp } from "./ChunksHelp";
import { DeleteDocumentButton } from "./DeleteDocumentButton";
import { ProcessPendingButton } from "./ProcessPendingButton";
import { RecalibrateButton } from "./RecalibrateButton";
import { RecalibrateDocumentButton } from "./RecalibrateDocumentButton";
import { ProjectActions } from "../ProjectActions";
import { EditProjectName } from "../EditProjectName";
import { DocumentSearch } from "./DocumentSearch";
import { getT } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * One project: what is in it, what is still working, and what is missing.
 *
 * The projects list answers "is this project ready" with a chip. This answers
 * "why not, and what do I do about it" — which is the question the chip
 * provokes and, until now, had no page to send anyone to.
 *
 * ---------------------------------------------------------------------------
 * WHY EVERY DOCUMENT IS LISTED, INCLUDING THE ONES THAT WENT WRONG
 * ---------------------------------------------------------------------------
 *
 * A document that failed extraction, or is still pending, or produced zero
 * chunks, is INVISIBLE to search — and a user who uploaded it has no way to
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

/** In sync with `karant_commercial_doc_types()` in 0017. */
const COMMERCIAL = new Set(["contract", "sow", "cost_sheet", "tor"]);

/* `check_coverage`'s reason codes, each mapped to a sentence a person reads. */
const COVERAGE_REASON_KEYS = new Set([
  "no_documents",
  "no_commercial_documents_uploaded",
  "commercial_documents_not_ready",
  "ok",
]);

type Coverage = {
  ready: boolean;
  reason: string;
  missing_files: string[];
  docs_total: number;
  docs_embedded: number;
  critical_total: number;
  critical_embedded: number;
  fragments: string[];
};

type DocRow = {
  id: string;
  filename: string;
  doc_type: string | null;
  status: string;
  page_count: number | null;
  size_bytes: number | null;
  has_text_layer: boolean | null;
  last_error: string | null;
  created_at: string;
};

/**
 * Contract value, in baht.
 *
 * CLAUDE.md: "`฿` stays for `contract_value_thb`, which genuinely is baht — but
 * never for a `*Usd` field." The sign is U+0E3F, inside the Thai block, so the
 * `no-thai-in-ui` guard stops on it — correctly, since that guard cannot tell
 * currency from language.
 *
 * Pulled out of the JSX for a practical reason as well as a tidy one: the guard
 * honours a marker on the line or in a plain comment block above it, and a JSX
 * `{/* … *\/}` is neither.
 */
function formatBaht(value: number | string | null): string {
  if (!value) return "";
  // guard-allow:no-thai-in-ui — U+0E3F BAHT SIGN, currency not language
  return ` · ฿${Number(value).toLocaleString("en-GB")}`;
}

function formatBytes(n: number | null): string {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const { id } = await params;
  const { page: pageParam, q: qParam } = await searchParams;
  /*
    Trimmed and bounded. The value goes into a LIKE pattern, and an unbounded
    filter string is a query nobody asked for.
  */
  const query = (qParam ?? "").trim().slice(0, 120);
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = await createClient();
  const t = await getT();

  /*
    THE PAGER MUST CARRY THE FILTER. `?page=2` alone dropped `q`, so paging
    through a filtered list silently widened it back to every document — the
    second page answered a different question from the first.
  */
  const pageHref = (n: number) =>
    query ? `?q=${encodeURIComponent(query)}&page=${n}` : `?page=${n}`;

  /*
    RLS decides whether this row is visible. A project outside the caller's
    assignments returns no row and this 404s — the same answer a project that
    does not exist gives, which is deliberate: distinguishing them would confirm
    the existence of another tenant's project to someone who cannot read it.
  */
  const { data: project } = await supabase
    .from("projects")
    .select("id, name, slug, status, client_id, contract_value_thb, created_at")
    .eq("id", id)
    .maybeSingle();

  if (!project) notFound();

  const [{ data: client }, { data: docs, count: docCount }, { data: cov }] = await Promise.all([
    project.client_id
      ? supabase.from("clients").select("name").eq("id", project.client_id).maybeSingle()
      : Promise.resolve({ data: null }),
    /*
      `count: "exact"` so the pager knows how many pages exist. Ordered oldest
      first so a document's number is STABLE — newest-first would renumber every
      row each time something is uploaded, and "#7" in a conversation would stop
      meaning anything an hour later.
    */
    /*
      The filter is applied in SQL, over the WHOLE project — not to the thirty
      rows this page happens to hold. Filtering client-side would search page one
      and report nothing for a file on page two, which is worse than no search
      because it answers confidently.

      `%` and `_` are escaped: they are LIKE wildcards, and a user typing an
      underscore — which every filename in this corpus contains — would
      otherwise get a pattern matching any character.
    */
    (query
      ? supabase
          .from("documents")
          .select(
            "id, filename, doc_type, status, page_count, size_bytes, has_text_layer, last_error, created_at",
            { count: "exact" },
          )
          .eq("project_id", id)
          .ilike("filename", `%${query.replace(/[\\%_]/g, (m) => `\\${m}`)}%`)
      : supabase
          .from("documents")
          .select(
            "id, filename, doc_type, status, page_count, size_bytes, has_text_layer, last_error, created_at",
            { count: "exact" },
          )
          .eq("project_id", id)
    )
      .order("created_at", { ascending: true })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.rpc("check_coverage", { p_project_id: id }),
  ]);

  const documents = (docs ?? []) as DocRow[];

  /*
    WHAT THE PRE-UPLOAD GATES FOUND, fetched for the documents on this page.

    S6 requires a cross-client conflict to be "flagged as a conflict, never
    silently resolved". A row in `document_findings` that nothing renders is not
    a flag — it is a log entry with better storage. This is where a person
    actually looks at their documents, so it is where the flag belongs.

    Scoped to the ids already on screen rather than the whole project: a
    thousand-document project should not pay for findings it will not show.
  */
  const { data: findingRows } = documents.length
    ? await supabase
        .from("document_findings")
        .select("document_id, kind, sample, occurrences, advice")
        .in("document_id", documents.map((d) => d.id))
    : { data: [] };

  const findingsByDoc = new Map<string, { kind: string; sample: string; occurrences: number; advice: string | null }[]>();
  for (const f of (findingRows ?? []) as { document_id: string; kind: string; sample: string; occurrences: number; advice: string | null }[]) {
    findingsByDoc.set(f.document_id, [...(findingsByDoc.get(f.document_id) ?? []), f]);
  }
  const totalDocuments = docCount ?? documents.length;
  const pageCount = Math.max(1, Math.ceil(totalDocuments / PAGE_SIZE));
  const firstNumber = (page - 1) * PAGE_SIZE + 1;
  const coverage = (cov as Coverage[] | null)?.[0] ?? null;

  /*
    COUNTED IN SQL, NOT BY FETCHING ROWS.

    The first version selected every chunk and counted in JavaScript. PostgREST
    caps a response at 1,000 rows, so on this corpus it read 1,000 of 2,030 and
    reported the rest as ZERO — the page then said "20 documents produced no
    text", in red, about documents that were indexed perfectly well. A count
    that silently truncates accuses the pipeline of losing work it did not lose.
  */
  const { data: counts } = await supabase.rpc("document_chunk_counts", { p_project_id: id });
  const chunkCount = new Map<string, number>();
  const citableCount = new Map<string, number>();
  for (const c of (counts ?? []) as unknown as { document_id: string; chunks: number; citable_chunks: number }[]) {
    chunkCount.set(c.document_id, Number(c.chunks));
    citableCount.set(c.document_id, Number(c.citable_chunks));
  }

  /*
    Summed from the SAME source the table uses, so the number in the delete
    dialog is the number on the page. Counting it separately would let the two
    disagree, and a confirmation that overstates or understates what it destroys
    is worse than one that gives no number at all.

    Note this is the whole project, not the filtered page: deleting a project
    does not respect a filename filter.
  */
  const totalChunks = [...chunkCount.values()].reduce((a, b) => a + b, 0);

  /*
    THE DOCUMENTS THE COVERAGE GATE IS WAITING ON.

    "Commercial documents still processing" is true and useless on its own. This
    is the list behind it: which files, what state, and whether anything is
    stuck rather than merely slow.
  */
  const commercial = documents.filter((d) => d.doc_type && COMMERCIAL.has(d.doc_type));
  const blocking = commercial.filter((d) => d.status !== "embedded");

  const working = documents.filter((d) =>
    ["pending", "extracting", "extracted", "captioning", "chunked"].includes(d.status));
  const failed = documents.filter((d) => d.status === "failed");
  const silent = documents.filter(
    (d) => ["chunked", "embedded"].includes(d.status) && (chunkCount.get(d.id) ?? 0) === 0);

  return (
    <div className="p-4 sm:p-6 lg:p-10 max-w-6xl mx-auto w-full">
      <Link href="/projects" className="k-muted text-sm hover:underline">
        {t("project.back")}
      </Link>

      <div className="flex items-start justify-between gap-4 flex-wrap mt-3 mb-6">
        <div className="min-w-0">
          <EditProjectName projectId={id} name={project.name} slug={project.slug} />
          <p className="k-muted text-sm mt-1">
            {client?.name ? `${client.name} · ` : ""}
            <span className="k-mono">{project.slug}</span>
            {formatBaht(project.contract_value_thb)}
          </p>
          {/*
            Archived is stated, not implied. A project that quietly still
            answers questions while being "archived" is the kind of thing
            someone discovers in front of a client.
          */}
          {project.status === "archived" && (
            <span className="k-chip k-chip-stale mt-2 inline-block">{t("project.archived")}</span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <ProjectActions
            projectId={id}
            projectName={project.name}
            status={project.status}
            documentCount={totalDocuments}
            chunkCount={totalChunks}
          />
          <Link href="/upload" className="k-btn text-sm px-4 py-2">
            {t("project.addDocuments")}
          </Link>
        </div>
      </div>

      {/* --- readiness, and what it is waiting for ------------------------- */}
      {coverage && (
        <section
          className="k-card p-4 sm:p-5 mb-6"
          style={{
            borderLeft: `3px solid var(${coverage.ready ? "--verify" : coverage.reason === "no_documents" ? "--line" : "--crit"})`,
          }}
        >
          <div className="flex items-baseline gap-3 flex-wrap">
            <h2 className="font-bold">
              {COVERAGE_REASON_KEYS.has(coverage.reason)
                ? t(`project.coverage.${coverage.reason}`)
                : coverage.reason}
            </h2>
            <span className="k-mono text-[11px] k-muted">{coverage.reason}</span>
          </div>

          <div className="flex gap-4 sm:gap-6 flex-wrap mt-3 text-sm">
            <Stat label={t("project.stat.docsSearchable")} value={`${coverage.docs_embedded} / ${coverage.docs_total}`} />
            <Stat label={t("project.stat.commercialSearchable")} value={`${coverage.critical_embedded} / ${coverage.critical_total}`} />
            <Stat label={t("project.stat.chunksIndexed")} value={[...chunkCount.values()].reduce((a, b) => a + b, 0).toLocaleString("en-GB")} />
          </div>

          {/*
            The list behind "still processing". Without it the message names a
            state and gives no way to act on it — which is what it did before.
          */}
          {blocking.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wide k-muted mb-2">
                {blocking.length === 1
                  ? t("project.waitingOne")
                  : t("project.waitingMany", { count: blocking.length })}{" "}
                <WaitingHelp />
              </p>
              <ul className="space-y-1.5">
                {blocking.map((d) => {
                  const st = STATUS[d.status];
                  return (
                    <li key={d.id} className="flex items-baseline gap-2 flex-wrap text-sm">
                      <span className={`k-chip ${st?.chip ?? "k-chip-quiet"} shrink-0`}>
                        {st ? t(st.labelKey) : d.status}
                      </span>
                      <span className="break-all">{d.filename}</span>
                      {d.status === "failed" && d.last_error && (
                        <span className="text-xs" style={{ color: "var(--crit)" }}>
                          {d.last_error.slice(0, 120)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/*
            OUTSIDE the `blocking.length > 0` block on purpose. Inside it, a
            successful run removed the backlog, unmounted the section, and took
            the confirmation with it — so the work vanished with no evidence it
            had happened.
          */}
          <ProcessPendingButton projectId={id} pending={blocking.length} />
          <RecalibrateButton projectId={id} />

          {coverage.missing_files.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wide k-muted mb-1">
                {t("project.namedMissing")}
              </p>
              <p className="k-mono text-xs break-all">{coverage.missing_files.join(" · ")}</p>
            </div>
          )}

          {/*
            Reporting absence of a clause as absence of an obligation is the
            worst output this product can produce. So a project that is not
            ready says what that means for answers, on the page, every time.
          */}
          {!coverage.ready && (
            <p className="k-muted text-xs mt-4">{t("project.notReadyNote")}</p>
          )}
        </section>
      )}

      {/* --- anything a user needs to act on ------------------------------- */}
      {(failed.length > 0 || silent.length > 0 || working.length > 0) && (
        <div className="flex gap-2 flex-wrap mb-4 text-sm">
          {working.length > 0 && (
            <span className="k-chip k-chip-ink">
              {t("project.chip.processing", { count: working.length })}
            </span>
          )}
          {failed.length > 0 && (
            <span className="k-chip k-chip-crit">
              {t("project.chip.failed", { count: failed.length })}
            </span>
          )}
          {silent.length > 0 && (
            <span className="k-chip k-chip-crit" title={t("project.chip.noTextTitle")}>
              {t("project.chip.noText", { count: silent.length })}
            </span>
          )}
        </div>
      )}

      {/* --- the documents ------------------------------------------------ */}
      <div className="flex items-end justify-between gap-3 flex-wrap mb-2">
        <h2 className="font-bold">
          {t("project.documents")}{" "}
          <span className="k-muted font-normal">({totalDocuments.toLocaleString("en-GB")})</span>
        </h2>
        <DocumentSearch total={totalDocuments} />
      </div>

      {documents.length === 0 ? (
        <div className="k-card p-6">
          <p className="font-medium text-sm mb-1">{t("project.emptyTitle")}</p>
          <p className="k-muted text-sm">{t("project.emptyBody")}</p>
        </div>
      ) : (
        <div className="k-card overflow-x-auto">
          <table className="w-full text-sm min-w-[40rem]">
            <thead>
              <tr className="k-muted text-[11px] uppercase tracking-wide">
                <th className="text-right px-2 sm:px-3 py-3 font-medium w-10">#</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("project.col.file")}</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("project.col.type")}</th>
                <th className="text-left px-3 sm:px-4 py-3 font-medium">{t("project.col.state")}</th>
                <th className="text-right px-3 sm:px-4 py-3 font-medium">{t("project.col.pages")}</th>
                <th className="text-right px-3 sm:px-4 py-3 font-medium whitespace-nowrap">
                  {t("project.col.chunks")} <ChunksHelp />
                </th>
                <th className="text-right px-3 sm:px-4 py-3 font-medium">{t("project.col.size")}</th>
                {/*
                  No header text. The column holds one verb per row and a label
                  above it would read as though the whole table were about
                  deleting.
                */}
                <th className="px-2 sm:px-3 py-3 font-medium w-16">
                  <span className="sr-only">{t("project.col.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {documents.map((d, i) => {
                const st = STATUS[d.status];
                const total = chunkCount.get(d.id) ?? 0;
                const citable = citableCount.get(d.id) ?? 0;
                return (
                  <tr key={d.id} style={{ borderTop: "1px solid var(--line)" }}>
                    {/*
                      Numbered from the page offset, ordered oldest first, so a
                      row's number does not move when something new is uploaded.
                      A number that changes under you is worse than none.
                    */}
                    <td className="px-2 sm:px-3 py-3 text-right k-tabular k-muted text-xs align-top">
                      {firstNumber + i}
                    </td>
                    <td className="px-3 sm:px-4 py-3">
                      {/*
                        The filename is the link, because "where did this come
                        from" is the question a citation provokes and the answer
                        is this document's own page. Thai carries lang="th": the
                        interface is English, the corpus is not.
                      */}
                      <Link href={`/sources/${d.id}`} className="break-all underline" lang="th">
                        {d.filename}
                      </Link>
                      {/*
                        A CONFLICT IS NAMED, NEVER RESOLVED FOR THE USER.

                        `foreign_client` is another client's material inside this
                        project — the case S6 calls a confidentiality event if it
                        goes unnoticed. It is styled apart from the secret
                        findings because the decision is different: one is "should
                        this document be here at all", the other is "this needs
                        redacting before anyone sees it".
                      */}
                      {(findingsByDoc.get(d.id) ?? []).length > 0 && (
                        <div className="mt-1.5 space-y-1">
                          {(findingsByDoc.get(d.id) ?? []).map((f, i) => (
                            <div key={i} className="text-xs flex items-start gap-1.5 flex-wrap">
                              <span
                                className="k-chip"
                                style={
                                  f.kind === "foreign_client"
                                    ? { background: "var(--crit)", color: "white" }
                                    : { background: "var(--stale, #c9a227)", color: "black" }
                                }
                              >
                                {f.kind === "foreign_client"
                                  ? t("project.foreignClient")
                                  : f.kind.replace("secret_", "")}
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
                    <td className="px-3 sm:px-4 py-3">
                      <span className="k-mono text-xs">{d.doc_type ?? "—"}</span>
                    </td>
                    <td className="px-3 sm:px-4 py-3">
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
                    <td className="px-3 sm:px-4 py-3 text-right k-tabular">{d.page_count ?? "—"}</td>
                    <td className="px-3 sm:px-4 py-3 text-right k-tabular">
                      {total === 0 ? (
                        <span style={{ color: "var(--crit)" }} title={t("project.zeroChunksTitle")}>
                          0
                        </span>
                      ) : (
                        <>
                          {total.toLocaleString("en-GB")}
                          {/*
                            Non-citable chunks are transcriptions and captions:
                            they inform an answer and may never be quoted. A
                            single total would hide that entirely.
                          */}
                          {citable < total && (
                            <span className="k-muted text-xs">
                              {t("project.unquotable", { count: total - citable })}
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-3 sm:px-4 py-3 text-right k-tabular">{formatBytes(d.size_bytes)}</td>
                    <td className="px-2 sm:px-3 py-3 text-right align-top">
                      <div className="flex flex-col items-end gap-1">
                        <DeleteDocumentButton
                          documentId={d.id}
                          projectId={id}
                          filename={d.filename}
                          chunkCount={total}
                        />
                        {/*
                          Per-row, because the project button is bounded and works
                          in id order: the file someone just re-uploaded can sit
                          behind hundreds of chunks they did not touch.
                        */}
                        <RecalibrateDocumentButton documentId={d.id} filename={d.filename} />
                      </div>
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
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="k-muted text-[11px] uppercase tracking-wide">{label}</div>
      <div className="k-tabular font-bold">{value}</div>
    </div>
  );
}

