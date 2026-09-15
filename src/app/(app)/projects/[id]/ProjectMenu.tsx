"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/provider";
import { ProjectActions } from "../ProjectActions";

/**
 * The project's rarely-used actions — archive and delete — behind one control.
 *
 * They sat in the header beside the project's name, the most prominent place on
 * the page, for the two things a person does least and regrets most. The header
 * now carries what people come here to do (ask, start work) and these move one
 * press away, still labelled and still confirmed.
 *
 * THE PANEL IS HIDDEN, NOT UNMOUNTED. `ProjectActions` owns its delete dialog as
 * a child; unmounting the panel would unmount a dialog somebody is halfway
 * through typing a confirmation into. For the same reason a press INSIDE that
 * dialog is inside this component's tree and never counts as "outside", and
 * Escape leaves the panel alone while a dialog is open over it.
 */
export function ProjectMenu(props: {
  projectId: string;
  projectName: string;
  status: string;
  documentCount: number;
  chunkCount: number;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    /* Focus goes back to the trigger when the panel closes while focus was in
       it — a hidden panel holding focus leaves a keyboard user nowhere. */
    const close = () => {
      const focusWasInside = ref.current?.contains(document.activeElement) ?? false;
      setOpen(false);
      if (focusWasInside) triggerRef.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (ref.current?.querySelector('[aria-modal="true"]')) return;
      close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="k-menu">
      <button
        ref={triggerRef}
        type="button"
        className="k-btn-ghost inline-flex items-center justify-center w-9 h-9"
        aria-label={t("workspace.menu.aria")}
        aria-expanded={open}
        aria-controls="project-menu-panel"
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      <div id="project-menu-panel" className="k-menu-panel" hidden={!open}>
        <ProjectActions {...props} stacked />
      </div>
    </div>
  );
}
