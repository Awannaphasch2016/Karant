"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { renameProject } from "./project-actions";

/**
 * Rename a project in place.
 *
 * The heading becomes the input, rather than opening a dialog: renaming is a
 * small, reversible edit and a modal would make it feel like the destructive
 * actions sitting a few pixels away. Escape cancels, Enter saves, and the
 * original is restored on cancel — so a mistyped name costs one key.
 *
 * The slug is shown but not editable, and the panel says why: it is what other
 * things refer to, and `slugify()` yields nothing usable from Thai, so
 * regenerating it on rename would replace a meaningful slug with a random
 * suffix the first time a project is renamed into Thai.
 */
export function EditProjectName({
  projectId,
  name,
  slug,
}: {
  projectId: string;
  name: string;
  slug: string;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep in step if the server sends a new name after a save elsewhere.
  useEffect(() => { if (!editing) setValue(name); }, [name, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  function save() {
    if (value.trim() === name) { setEditing(false); return; }
    setError(null);
    startTransition(async () => {
      const r = await renameProject(projectId, value);
      if (r.ok) setEditing(false);
      else setError(r.message);
    });
  }

  function cancel() {
    setValue(name);
    setError(null);
    setEditing(false);
  }

  if (!editing) {
    return (
      <div className="min-w-0">
        <div className="flex items-baseline gap-2 flex-wrap">
          <h1 className="text-xl sm:text-2xl font-bold break-words" lang="th">{name}</h1>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="k-btn-ghost text-[11px] px-2 py-0.5 shrink-0"
            aria-label="Rename this project"
          >
            Edit
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 w-full max-w-lg">
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); save(); }
          if (e.key === "Escape") { e.preventDefault(); cancel(); }
        }}
        disabled={pending}
        className="k-select px-3 py-2 text-lg font-bold w-full"
        aria-label="Project name"
        spellCheck={false}
        /*
          The corpus is Thai, so a Thai project name is the normal case even
          though the interface around it is English.
        */
        lang="th"
      />
      <div className="flex items-center gap-2 mt-2 flex-wrap">
        <button type="button" onClick={save} disabled={pending} className="k-btn text-xs px-3 py-1.5">
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={cancel} disabled={pending} className="k-btn-ghost text-xs px-3 py-1.5">
          Cancel
        </button>
        <span className="k-muted text-[11px]">
          The slug stays <span className="k-mono">{slug}</span> — it is what other records refer to.
        </span>
      </div>
      {error && <p className="text-sm mt-2" style={{ color: "var(--crit)" }}>{error}</p>}
    </div>
  );
}
