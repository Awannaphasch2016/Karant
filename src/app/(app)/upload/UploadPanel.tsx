"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { uploadFiles, type FileProgress, type FileState } from "@/lib/ingest/upload";
import { useT } from "@/lib/i18n/provider";

/**
 * The upload surface — SPRINTS.md S2 items 5 and 6.
 *
 * Everything here runs in the tab. Files are hashed, archives expanded, and
 * bytes PUT straight to R2 on a presigned URL; the only things that reach a
 * Vercel function are a hash, a size and a filename.
 *
 * The progress list is the acceptance criterion, not decoration. It has to
 * distinguish processing · deduped · blank template · fragment ·
 * failed-and-retryable, because a user who cannot tell "already held" from
 * "lost" will upload the file again — which is exactly what the dedupe exists
 * to prevent.
 */

type Project = { id: string; name: string };

/*
  KEYS. `FileState` is a union the pipeline emits and never changes; the words
  shown for it are interface. The distinctions the comments below defend are
  carried in the dictionary values, in both languages:

  · `expanded` is deliberately not "Stored" — the container is read and
    discarded, and only its entries become documents (see `uploadFiles()`).
  · `done` is "Stored", NOT "Indexed" — a user told a file is ready will ask
    questions of it, and a stored-but-unindexed document answers none of them
    while looking present.
*/
const STATE_KEY: Record<FileState, string> = {
  queued: "upload.state.queued",
  hashing: "upload.state.hashing",
  expanding: "upload.state.expanding",
  expanded: "upload.state.expanded",
  uploading: "upload.state.uploading",
  recording: "upload.state.recording",
  done: "upload.state.done",
  extracting: "upload.state.extracting",
  indexed: "upload.state.indexed",
  needs_ocr: "upload.state.needs_ocr",
  deduped: "upload.state.deduped",
  blank_template: "upload.state.blank_template",
  fragment: "upload.state.fragment",
  failed: "upload.state.failed",
};

/** Maps to the palette already used across the app. */
function stateColour(state: FileState): string {
  switch (state) {
    // Only `indexed` is the success colour. `done` means stored and not yet
    // searchable, which is a waypoint, not an outcome.
    case "indexed": return "var(--verify)";
    case "done": return "var(--stale)";
    case "expanded": return "var(--stale)";
    case "deduped": return "var(--stale)";
    /*
      A blank template and a fragment are not errors — the upload worked and the
      file is exactly what it is. They are warnings about what the document can
      be relied on FOR, which is a different thing and gets a different colour
      from red.
    */
    case "needs_ocr":
    case "blank_template":
    case "fragment": return "var(--stale)";
    case "failed": return "var(--danger, #d33)";
    default: return "var(--muted, #888)";
  }
}

const isBusy = (s: FileState) =>
  s === "queued" || s === "hashing" || s === "expanding" || s === "uploading" ||
  s === "recording" || s === "extracting";

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function UploadPanel({ projects, initialProjectId }: { projects: Project[]; initialProjectId?: string }) {
  const t = useT();
  /*
    NO `?? projects[0]?.id` — issue #16.

    That fallback was the defect. `projects[0]` is the alphabetically first
    project in the organisation, so every arrival with no project named aimed at
    the SAME project, confidently and silently, and a person who dropped a file
    without touching the dropdown filed it under a client they were not working
    on. A document in the wrong project's corpus is retrievable there, and an
    answer will cite it with a resolvable anchor — mechanically correct and
    about someone else's contract.

    Unselected is the safe state, and the code below already treats it as one:
    `start()` returns early on an empty `projectId`, so nothing can be uploaded
    until a person has said where. An empty picker asks a question; a pre-filled
    one answers it wrongly.

    `initialProjectId` is already resolved server-side against the RLS-scoped
    list (see page.tsx), so it is either a project this reader may see or
    undefined. The `find` stays regardless: a client component must not trust an
    id just because a prop carried it.
  */
  const [projectId, setProjectId] = useState(
    projects.find((p) => p.id === initialProjectId)?.id ?? "",
  );
  const [rows, setRows] = useState<FileProgress[]>([]);
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Manual entry
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [manualMsg, setManualMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [manualBusy, setManualBusy] = useState(false);

  /*
    Progress arrives as a stream of whole-row snapshots keyed by id, so this
    replaces by id rather than appending. Appending would produce one row per
    progress tick — thousands for a large file.
  */
  const emit = useCallback((p: FileProgress) => {
    setRows((prev) => {
      const i = prev.findIndex((r) => r.id === p.id);
      if (i === -1) return [...prev, p];
      const next = prev.slice();
      next[i] = p;
      return next;
    });
  }, []);

  const start = useCallback(
    async (files: File[]) => {
      if (!files.length || !projectId) return;
      const controller = new AbortController();
      abortRef.current = controller;
      setRunning(true);
      try {
        await uploadFiles({ files, projectId, emit, signal: controller.signal });
      } finally {
        setRunning(false);
        abortRef.current = null;
      }
    },
    [projectId, emit],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      void start(Array.from(e.dataTransfer.files));
    },
    [start],
  );

  const submitManual = useCallback(async () => {
    // Same rule as `start()`: nothing is written until a project is named.
    if (!projectId) return;
    setManualBusy(true);
    setManualMsg(null);
    try {
      const res = await fetch("/api/uploads/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          title,
          body,
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setManualMsg({
          ok: false,
          text: String(data.error ?? t("upload.manual.failed", { status: res.status })),
        });
      } else {
        setManualMsg({
          ok: true,
          text: t(data.segmented ? "upload.manual.savedSegmented" : "upload.manual.saved", {
            chars: data.charLength,
          }),
        });
        setTitle("");
        setBody("");
        setTags("");
      }
    } catch (err) {
      setManualMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setManualBusy(false);
    }
  }, [projectId, title, body, tags, t]);

  const summary = useMemo(() => {
    const by = (s: FileState) => rows.filter((r) => r.state === s).length;
    return {
      total: rows.length,
      /*
        `stored` counts BOTH terminal storage states, because both mean the
        bytes are safely in R2 and a row exists. `indexed` is the stronger claim
        and gets its own chip — a file that is stored but not indexed answers no
        questions, and rolling the two together would report a project as ready
        when half of it is unsearchable.
      */
      stored: by("done") + by("indexed"),
      indexed: by("indexed"),
      needsOcr: by("needs_ocr"),
      deduped: by("deduped"),
      failed: by("failed"),
      busy: rows.filter((r) => isBusy(r.state)).length,
    };
  }, [rows]);

  if (!projects.length) {
    return (
      <div className="k-card p-4 text-sm">
        <b>{t("upload.noProjectsTitle")}</b>
        <div className="k-muted mt-1">{t("upload.noProjectsBody")}</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* --- where ------------------------------------------------------- */}
      <div>
        <div className="flex items-center gap-3 flex-wrap">
          <label htmlFor="project" className="text-sm font-medium">{t("upload.project")}</label>
          <select
            id="project"
            className="k-select px-3 py-2 text-sm"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            disabled={running}
          >
            {/*
              The empty option is rendered ONLY while nothing is chosen, so it
              cannot be re-selected by accident once a choice exists — and while
              it is showing, the dropdown reads as a question rather than as an
              answer somebody already gave.
            */}
            {!projectId && <option value="">{t("upload.chooseProject")}</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        {!projectId && (
          <p
            className="text-sm mt-2 px-3 py-2 rounded max-w-2xl leading-relaxed"
            style={{
              background: "var(--crit-bg)",
              color: "var(--crit)",
              borderLeft: "2px solid var(--crit)",
            }}
            role="status"
          >
            {t("upload.noProjectChosen")}
          </p>
        )}
      </div>

      {/* --- files ------------------------------------------------------- */}
      <section>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className="k-card p-8 text-center"
          style={{
            borderStyle: "dashed",
            borderWidth: 2,
            /*
              A drop with no project chosen is refused by `start()`, and a
              refusal nobody can see is the same silence this issue is about —
              so the zone is drawn as refusing rather than as ready.
            */
            borderColor: !projectId
              ? "var(--crit)"
              : dragging
                ? "var(--verify)"
                : "var(--line)",
            opacity: projectId ? 1 : 0.6,
            transition: "border-color .12s",
          }}
        >
          <div className="text-sm font-medium">{t("upload.drop")}</div>
          <div className="k-muted text-xs mt-1.5 max-w-lg mx-auto leading-relaxed">
            {t("upload.dropNote")}
          </div>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              void start(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          {/* Blocked until a project is chosen — the notice above says why. */}
          <button
            type="button"
            className="k-btn-ghost text-xs px-3 py-1.5 mt-4"
            onClick={() => inputRef.current?.click()}
            disabled={running || !projectId}
          >
            {t("upload.choose")}
          </button>
          {running && (
            <button
              type="button"
              className="k-btn-ghost text-xs px-3 py-1.5 mt-4 ml-2"
              onClick={() => abortRef.current?.abort()}
            >
              {t("upload.stop")}
            </button>
          )}
        </div>

        {rows.length > 0 && (
          <>
            <div className="flex gap-2 flex-wrap mt-4 mb-2">
              <span className="k-chip k-chip-quiet k-tabular">
                {t("upload.chip.total", { count: summary.total })}
              </span>
              {summary.busy > 0 && (
                <span className="k-chip k-chip-quiet k-tabular">
                  {t("upload.chip.busy", { count: summary.busy })}
                </span>
              )}
              <span className="k-chip k-chip-quiet k-tabular">
                {t("upload.chip.stored", { count: summary.stored })}
              </span>
              {summary.indexed > 0 && (
                <span className="k-chip k-chip-quiet k-tabular">
                  {t("upload.chip.indexed", { count: summary.indexed })}
                </span>
              )}
              {summary.needsOcr > 0 && (
                <span className="k-chip k-chip-quiet k-tabular">
                  {t("upload.chip.needsOcr", { count: summary.needsOcr })}
                </span>
              )}
              {summary.deduped > 0 && (
                <span className="k-chip k-chip-quiet k-tabular">
                  {t("upload.chip.deduped", { count: summary.deduped })}
                </span>
              )}
              {summary.failed > 0 && (
                <span className="k-chip k-chip-quiet k-tabular">
                  {t("upload.chip.failed", { count: summary.failed })}
                </span>
              )}
            </div>

            {/*
              `overflow-x-auto`, not `overflow-hidden`. Hidden CLIPS: on a phone
              the Size and State columns were simply gone, with no scrollbar and
              nothing to suggest they existed. A wide table must scroll inside
              its own card — never the page, and never silently.
            */}
            <div className="k-card overflow-x-auto">
              <table className="w-full text-sm min-w-[34rem]">
                <thead>
                  <tr className="k-muted text-[11px] uppercase tracking-wide">
                    <th className="text-left font-medium px-4 py-2.5">{t("upload.col.file")}</th>
                    <th className="text-right font-medium px-4 py-2.5">{t("upload.col.size")}</th>
                    <th className="text-left font-medium px-4 py-2.5">{t("upload.col.state")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} style={{ borderTop: "1px solid var(--line)" }}>
                      <td className="px-4 py-2.5">
                        {/*
                          A filename out of a Thai government archive renders
                          Thai. `lang="th"` on the element is what tells the
                          browser to reach for Sarabun's thai subset — the page
                          itself is lang="en", which describes the INTERFACE.
                        */}
                        <span lang="th">{r.archivePath ?? r.name}</span>
                        {r.nameInferred && (
                          <span className="k-muted text-[11px] ml-2">
                            {t("upload.nameDecoded", { encoding: r.nameEncoding ?? "" })}
                          </span>
                        )}
                        {r.state === "deduped" && r.duplicateOf && (
                          <div className="k-muted text-xs mt-0.5">
                            {t("upload.duplicateOfLead")} <span lang="th">{r.duplicateOf}</span>{" "}
                            {t("upload.duplicateOfRest")}
                          </div>
                        )}
                        {r.state === "failed" && (
                          <div className="text-xs mt-0.5" style={{ color: "var(--danger, #d33)" }}>
                            {r.error}
                            {r.retryable ? t("upload.retryable") : t("upload.notRetryable")}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right k-tabular k-mono text-xs">
                        {formatBytes(r.sizeBytes)}
                      </td>
                      <td className="px-4 py-2.5" style={{ minWidth: 190 }}>
                        <span className="text-xs" style={{ color: stateColour(r.state) }}>
                          {t(STATE_KEY[r.state])}
                        </span>
                        {isBusy(r.state) && (
                          <div
                            aria-hidden
                            style={{
                              height: 3, marginTop: 6, background: "var(--line)", borderRadius: 2,
                            }}
                          >
                            <div
                              style={{
                                height: 3,
                                width: `${Math.round(r.fraction * 100)}%`,
                                background: "var(--verify)",
                                borderRadius: 2,
                                transition: "width .15s",
                              }}
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* --- manual entry ------------------------------------------------ */}
      <section>
        <h2 className="text-sm font-bold mb-1">{t("upload.manual.heading")}</h2>
        <p className="k-muted text-sm max-w-2xl mb-3 leading-relaxed">{t("upload.manual.lede")}</p>

        <div className="k-card p-4 space-y-3">
          <input
            className="k-select px-3 py-2 text-sm w-full"
            placeholder={t("upload.manual.subject")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
          <textarea
            className="k-select px-3 py-2 text-sm w-full"
            placeholder={t("upload.manual.body")}
            rows={6}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            lang="th"
          />
          <input
            className="k-select px-3 py-2 text-sm w-full"
            placeholder={t("upload.manual.tags")}
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              className="k-btn-ghost text-xs px-3 py-1.5"
              onClick={() => void submitManual()}
              disabled={manualBusy || !projectId || title.trim().length < 2 || !body.trim()}
            >
              {manualBusy ? t("upload.manual.saving") : t("upload.manual.save")}
            </button>
            {manualMsg && (
              <span
                className="text-xs"
                style={{ color: manualMsg.ok ? "var(--verify)" : "var(--danger, #d33)" }}
              >
                {manualMsg.text}
              </span>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
