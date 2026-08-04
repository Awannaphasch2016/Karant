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
 *
 * ---------------------------------------------------------------------------
 * IT FLIPS. IT DID NOT USE TO, AND THAT BROKE THE MOMENT THE COMPOSER MOVED
 * ---------------------------------------------------------------------------
 *
 * The panel always opened downward. That was invisible while every caller sat
 * near the top of a page — then `/ask` pinned its composer to the bottom of the
 * viewport, and the model picker's explanation opened straight off the screen
 * with no scrollbar to reach it: a help panel that cannot be read.
 *
 * Placement is decided from the BUTTON's rectangle at click time, not from the
 * panel's after render. Measuring the panel means opening it wrong and moving
 * it, which is a visible jump; the button's position is known before the panel
 * exists, and it is enough to answer both questions — is there room below, and
 * would this alignment run off the side.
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
  /** Decided at click time — see the note above. */
  const [placement, setPlacement] = useState<{ up: boolean; side: "left" | "right" }>({
    up: false,
    side: align,
  });
  const ref = useRef<HTMLSpanElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  /** Matches the `width` below; needed before the panel exists to measure. */
  const PANEL_REM = 22;

  function place() {
    const el = btnRef.current;
    if (!el) return { up: false, side: align };
    const r = el.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const width = Math.min(PANEL_REM * rem, window.innerWidth - 32);

    /*
      Opens upward when the button sits in the lower part of the viewport. A
      proportion rather than a measured height: the panel's height depends on its
      content, and being slightly conservative costs nothing while being wrong
      costs the whole panel.
    */
    const up = r.bottom > window.innerHeight * 0.55;

    /*
      And flips side when the requested alignment would run off an edge — on a
      narrow screen a right-aligned panel hanging off a control near the left
      margin is just as unreadable as one below the fold.
    */
    let side = align;
    if (side === "right" && r.right - width < 8) side = "left";
    else if (side === "left" && r.left + width > window.innerWidth - 8) side = "right";

    return { up, side };
  }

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
        ref={btnRef}
        type="button"
        onClick={() => {
          setOpen((v) => {
            if (!v) setPlacement(place());
            return !v;
          });
        }}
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
          className={
            "k-card absolute z-30 p-4 text-left whitespace-normal break-words " +
            (placement.side === "right" ? "right-0 " : "left-0 ") +
            (placement.up ? "bottom-full mb-2" : "top-full mt-2")
          }
          style={{
            width: "min(22rem, calc(100vw - 2rem))",
            boxShadow: "0 8px 30px rgba(0,0,0,0.18)",
            /*
              A panel taller than the space it has scrolls inside itself. Without
              this, a long explanation opened upward from a low control runs off
              the TOP instead — the same bug facing the other way.
            */
            maxHeight: "min(28rem, calc(100vh - 4rem))",
            overflowY: "auto",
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
