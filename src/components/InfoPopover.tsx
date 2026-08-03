"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The `i` dot and the panel it opens.
 *
 * Extracted from `ChunksHelp` when a second one was needed. The mechanics are
 * the part worth sharing, and two of them are load-bearing rather than polish:
 *
 * - **`whitespace-normal` on the panel.** These sit inside table headers and
 *   status lines, which carry `whitespace-nowrap`, and `white-space` INHERITS —
 *   including into an absolutely positioned descendant. The first version laid
 *   every paragraph out as one unbroken line shooting past a correctly sized
 *   box. Set here rather than on each caller, because a heading cell is exactly
 *   where `nowrap` lives.
 * - **dismiss on outside click and on Escape.** A popover that can only be
 *   closed by finding the same small target again is one people leave open.
 *
 * A client component rather than a `title` attribute, because a native tooltip
 * never appears on a touch device — and these explanations matter most on a
 * phone, where the column they annotate is scrolled out of view.
 */
export function InfoPopover({
  title,
  align = "right",
  ariaLabel,
  children,
}: {
  title: string;
  align?: "left" | "right";
  ariaLabel: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={ref} className="relative inline-block align-middle normal-case">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={ariaLabel}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold"
        style={{ border: "1px solid var(--line)", color: "var(--muted, #888)", lineHeight: 1 }}
      >
        i
      </button>

      {open && (
        <div
          role="dialog"
          className={`k-card absolute ${align === "right" ? "right-0" : "left-0"} z-30 mt-2 p-4 text-left whitespace-normal break-words`}
          style={{
            width: "min(22rem, calc(100vw - 2rem))",
            boxShadow: "0 8px 30px rgba(0,0,0,0.18)",
          }}
        >
          <p className="text-sm font-bold tracking-normal normal-case">{title}</p>
          <div className="k-muted text-xs mt-2 leading-relaxed tracking-normal normal-case space-y-2">
            {children}
          </div>
        </div>
      )}
    </span>
  );
}
