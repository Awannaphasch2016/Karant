"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The `ⓘ` beside the Chunks column.
 *
 * It exists because the table shows a number like `31 · 22 unquotable` and that
 * phrase is meaningless without the reason behind it — and the reason is one of
 * the few things in this product a user genuinely must understand: some text is
 * searchable but can never be quoted back as evidence.
 *
 * A client component rather than a `title` attribute, because a native tooltip
 * never appears on a touch device and this is the explanation that matters
 * most on a phone, where the column is scrolled out of view by default.
 */
export function ChunksHelp() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  /*
    Close on outside click and on Escape. A popover that can only be dismissed
    by finding the same small target again is a popover people leave open.
  */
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
        aria-label="What do the chunk numbers mean?"
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold"
        style={{
          border: "1px solid var(--line)",
          color: "var(--muted, #888)",
          lineHeight: 1,
        }}
      >
        i
      </button>

      {open && (
        /*
          `whitespace-normal` is not tidying — it is the fix.

          This popover renders inside a `<th>` carrying `whitespace-nowrap`, and
          `white-space` INHERITS, including into an absolutely positioned
          descendant. Every paragraph below was laid out as one unbroken line
          that shot out past the 22rem box, so the explanation was unreadable
          while the box looked correctly sized.

          Set here rather than on the header cell, because the component has to
          survive being dropped into any column heading — and heading cells are
          exactly the place `nowrap` lives.

          `break-words` covers the other half: a long unbroken token cannot be
          wrapped by `normal` alone and would overflow the same way.
        */
        <div
          role="dialog"
          className="k-card absolute right-0 z-30 mt-2 p-4 text-left whitespace-normal break-words"
          style={{ width: "min(22rem, calc(100vw - 2rem))", boxShadow: "0 8px 30px rgba(0,0,0,0.18)" }}
        >
          <p className="text-sm font-bold tracking-normal">Chunks, and what “unquotable” means</p>

          <p className="k-muted text-xs mt-2 leading-relaxed tracking-normal normal-case">
            A <b>chunk</b> is one searchable passage. A document is found through its chunks, so
            a document with <b>0</b> is invisible to search however healthy it looks.
          </p>

          <p className="k-muted text-xs mt-3 leading-relaxed tracking-normal normal-case">
            <b>Unquotable</b> chunks are retrievable but may never be shown as a quotation. There
            are two kinds, and they are not the same problem:
          </p>

          <ul className="k-muted text-xs mt-2 space-y-2 leading-relaxed tracking-normal normal-case">
            <li>
              {/*
                The illustration is described rather than shown. A Thai word
                pair here would be a hard-coded Thai string in the interface,
                which `no-thai-in-ui` refuses — correctly: real Thai reaches the
                screen from the database, never from a source file.
              */}
              <b>Transcribed scans.</b> A page with no text layer was read by a vision model. It
              produces fluent text that may be <i>nearly</i> what the page said — on one page in
              this project it rendered the Thai word for “resources” as the Thai word for
              “lecturer”, a one-character difference. Close enough to find the document, not close
              enough to quote in front of a client.
            </li>
            <li>
              <b>Image captions.</b> A description of a diagram or screenshot. It was never words
              the document contained, so quoting it would attribute the model’s sentence to your
              client’s contract.
            </li>
          </ul>

          {/*
            The question a number like "22 unquotable" actually provokes is
            "is that bad, and do I do something?" — and the honest answer
            differs by kind. Saying so here is the point of the popover.
          */}
          <p className="text-xs mt-3 font-bold tracking-normal normal-case">Does it need fixing?</p>
          <ul className="k-muted text-xs mt-1 space-y-1.5 leading-relaxed tracking-normal normal-case">
            <li>
              <b>Captions — no.</b> They are working as intended and will always be unquotable.
            </li>
            <li>
              <b>Scans — eventually.</b> Azure Document Intelligence returns the text{" "}
              <i>with coordinates</i>, which is what makes a scanned page quotable and lets a
              citation highlight the exact spot. Until it is configured, those pages stay
              searchable and unquotable. Nothing is lost meanwhile — it is recorded, not
              discarded.
            </li>
          </ul>

          <p className="k-muted text-[11px] mt-3 leading-relaxed tracking-normal normal-case">
            No answer is ever built on an unquotable chunk as evidence. That is enforced in the
            database, not by convention.
          </p>
        </div>
      )}
    </span>
  );
}
