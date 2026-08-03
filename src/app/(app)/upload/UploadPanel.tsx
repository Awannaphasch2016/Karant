"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { uploadFiles, type FileProgress, type FileState } from "@/lib/ingest/upload";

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

const STATE_LABEL: Record<FileState, string> = {
  queued: "Queued",
  hashing: "Hashing",
  expanding: "Expanding archive",
  // Deliberately not "Stored". The container is read and discarded; only its
  // entries become documents. See the note in uploadFiles().
  expanded: "Expanded — entries below",
  uploading: "Uploading",
  recording: "Recording",
  // Stored, but not yet answerable. Distinct from "Indexed" on purpose — a user
  // told a file is ready will ask questions of it, and a stored-but-unindexed
  // document answers none of them while looking present.
  done: "Stored",
  extracting: "Extracting",
  indexed: "Indexed — searchable",
  needs_ocr: "No text layer — needs OCR",
  deduped: "Skipped, duplicate",
  blank_template: "Blank template — no content",
  fragment: "Fragment — partial document",
  failed: "Failed",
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

export function UploadPanel({ projects }: { projects: Project[] }) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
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
        setManualMsg({ ok: false, text: String(data.error ?? `Failed (${res.status})`) });
      } else {
        setManualMsg({
          ok: true,
          text: `Saved and indexed — ${data.charLength} characters${data.segmented ? ", Thai segmented for search" : ""}.`,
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
  }, [projectId, title, body, tags]);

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
        <b>No projects yet.</b>
        <div className="k-muted mt-1">
          Create a project first — documents belong to one, and the database refuses an upload
          that does not name a project you can reach.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* --- where ------------------------------------------------------- */}
      <div className="flex items-center gap-3 flex-wrap">
        <label htmlFor="project" className="text-sm font-medium">Project</label>
        <select
          id="project"
          className="k-select px-3 py-2 text-sm"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          disabled={running}
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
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
            borderColor: dragging ? "var(--verify)" : "var(--line)",
            transition: "border-color .12s",
          }}
        >
          <div className="text-sm font-medium">Drop files or a .zip here</div>
          <div className="k-muted text-xs mt-1.5 max-w-lg mx-auto leading-relaxed">
            Files go straight to storage from your browser — nothing passes through the server.
            An archive is expanded here and each file inside is hashed on its own, so a duplicate
            folder inside it is skipped rather than stored twice.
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
          <button
            type="button"
            className="k-btn-ghost text-xs px-3 py-1.5 mt-4"
            onClick={() => inputRef.current?.click()}
            disabled={running}
          >
            Choose files
          </button>
          {running && (
            <button
              type="button"
              className="k-btn-ghost text-xs px-3 py-1.5 mt-4 ml-2"
              onClick={() => abortRef.current?.abort()}
            >
              Stop
            </button>
          )}
        </div>

        {rows.length > 0 && (
          <>
            <div className="flex gap-2 flex-wrap mt-4 mb-2">
              <span className="k-chip k-chip-quiet k-tabular">{summary.total} total</span>
              {summary.busy > 0 && <span className="k-chip k-chip-quiet k-tabular">{summary.busy} in progress</span>}
              <span className="k-chip k-chip-quiet k-tabular">{summary.stored} stored</span>
              {summary.indexed > 0 && <span className="k-chip k-chip-quiet k-tabular">{summary.indexed} indexed</span>}
              {summary.needsOcr > 0 && <span className="k-chip k-chip-quiet k-tabular">{summary.needsOcr} need OCR</span>}
              {summary.deduped > 0 && <span className="k-chip k-chip-quiet k-tabular">{summary.deduped} deduped</span>}
              {summary.failed > 0 && <span className="k-chip k-chip-quiet k-tabular">{summary.failed} failed</span>}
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
                    <th className="text-left font-medium px-4 py-2.5">File</th>
                    <th className="text-right font-medium px-4 py-2.5">Size</th>
                    <th className="text-left font-medium px-4 py-2.5">State</th>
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
                            name decoded as {r.nameEncoding} (the archive did not say)
                          </span>
                        )}
                        {r.state === "deduped" && r.duplicateOf && (
                          <div className="k-muted text-xs mt-0.5">
                            duplicate of <span lang="th">{r.duplicateOf}</span> — nothing was uploaded
                          </div>
                        )}
                        {r.state === "failed" && (
                          <div className="text-xs mt-0.5" style={{ color: "var(--danger, #d33)" }}>
                            {r.error}
                            {r.retryable
                              ? " — this one is worth retrying."
                              : " — retrying will not change this."}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right k-tabular k-mono text-xs">
                        {formatBytes(r.sizeBytes)}
                      </td>
                      <td className="px-4 py-2.5" style={{ minWidth: 190 }}>
                        <span className="text-xs" style={{ color: stateColour(r.state) }}>
                          {STATE_LABEL[r.state]}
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
        <h2 className="text-sm font-bold mb-1">Write it down instead</h2>
        <p className="k-muted text-sm max-w-2xl mb-3 leading-relaxed">
          For knowledge that lives in no file — a decision taken on a call, a constraint someone
          remembers. It is stored and indexed immediately, with no extraction step, and is
          searchable straight away.
        </p>

        <div className="k-card p-4 space-y-3">
          <input
            className="k-select px-3 py-2 text-sm w-full"
            placeholder="Subject"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
          <textarea
            className="k-select px-3 py-2 text-sm w-full"
            placeholder="Body — Thai or English"
            rows={6}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            lang="th"
          />
          <input
            className="k-select px-3 py-2 text-sm w-full"
            placeholder="Tags, comma separated (optional)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              className="k-btn-ghost text-xs px-3 py-1.5"
              onClick={() => void submitManual()}
              disabled={manualBusy || title.trim().length < 2 || !body.trim()}
            >
              {manualBusy ? "Saving…" : "Save entry"}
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
