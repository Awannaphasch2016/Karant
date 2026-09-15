"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useT } from "@/lib/i18n/provider";

/**
 * The one confirmation surface in this product.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT REPLACED, AND WHY THAT WAS NOT GOOD ENOUGH
 * -----------------------------------------------------------------------------
 *
 * Five controls asked through `window.confirm()`: stop a chain, restart a
 * pipeline, start a paid walk, stop an agent, revoke an MCP connection. Three
 * cannot be undone, one spends money, and the browser drew all five identically
 * — no theme, no typography, and two buttons reading OK and Cancel.
 *
 * "OK" is the problem. A person about to abandon a chain and a person about to
 * spend two dollars press the same word, so there is nothing in the dialog to
 * check their intent against. Here the committing button repeats the TRIGGER's
 * own label — the row says "Stop the chain workflow" and so does the button
 * that does it — which is the same rule the copy follows everywhere else: an
 * action keeps its name through the whole flow.
 *
 * -----------------------------------------------------------------------------
 * `<dialog>`, NOT A DIV
 * -----------------------------------------------------------------------------
 *
 * `showModal()` gives the focus trap, the Escape key, the inert background and
 * the top layer for free, and every one of those is a thing a hand-rolled modal
 * gets subtly wrong. The cost is that opening is imperative, which is the
 * effect below and nothing else.
 *
 * DISMISSING IS THE SAFE DIRECTION, so Escape and a backdrop click both cancel.
 * Confirming is only ever the explicit button.
 */
/*
  WRITTEN OUT, NOT ASSEMBLED. This was `k-modal-${tone}`, which produces the two
  correct class names and is still wrong: a class built from a variable cannot
  be found by grepping for it, and `k-class-is-defined` failed the build saying
  so within a minute of it being written. The rule is right — the whole value of
  that guard is that every class in the stylesheet can be found in the code and
  every class in the code can be found in the stylesheet, and one interpolation
  is enough to break the property in both directions.
*/
const TONE_CLASS = {
  neutral: "",
  spend: "k-modal-spend",
  destructive: "k-modal-destructive",
} as const;

export function ConfirmDialog({
  open, title, body, confirmLabel, tone = "neutral", busy = false, wide = false, children,
  onConfirm, onCancel,
}: {
  open: boolean;
  title: string;
  /** Paragraphs are split on a blank line: the first leads, the rest are the
   *  consequence, set quieter. The existing confirm strings already carry them. */
  body: string;
  confirmLabel: string;
  tone?: "neutral" | "spend" | "destructive";
  busy?: boolean;
  /*
    ROOM FOR A DISCLOSURE, not only a question.

    The sub-processor notice on /admin is a title, a lede, four headed points, an
    attestation and a version line. It was a second hand-rolled modal inside a
    table cell — while this file's header claimed to be the one confirmation
    surface in the product. `children` renders between the body and the actions
    so that notice can live here, and `wide` gives it the measure a list of
    headed points needs.
  */
  wide?: boolean;
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  /*
    AN ID PER INSTANCE. This was the literal `k-modal-title`, which was fine
    while one dialog existed per page and wrong the moment a table rendered one
    per row: /admin mounts a ConfirmDialog for every AI component, every closed
    `<dialog>` stays in the DOM, and `aria-labelledby` resolves to the FIRST
    element with that id — so a screen reader named every dialog after whichever
    row came first.
  */
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    /* `el.open` is checked both ways: calling showModal() on an open dialog
       throws, and close() on a closed one fires a stray cancel. */
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const [lead, ...rest] = body.split("\n\n").map((p) => p.trim()).filter(Boolean);

  return (
    <dialog
      ref={ref}
      className={wide ? "k-modal k-modal-wide" : "k-modal"}
      aria-labelledby={titleId}
      /* Escape. Prevented and routed through the same callback as Cancel, so
         the caller has ONE way to learn the person backed out. */
      onCancel={(e) => { e.preventDefault(); if (!busy) onCancel(); }}
      /* A click that lands on the dialog element itself is the backdrop — a
         click inside the sheet stops at the sheet. */
      onClick={(e) => { if (e.target === ref.current && !busy) onCancel(); }}
    >
      <div className={`k-modal-sheet ${TONE_CLASS[tone]}`}>
        <h2 id={titleId} className="k-modal-title">{title}</h2>
        {lead && <p className="k-modal-body">{lead}</p>}
        {rest.map((p, i) => (
          <p key={i} className="k-modal-note">{p}</p>
        ))}
        {children}
        <div className="k-modal-actions">
          <button
            type="button"
            className="k-btn-ghost text-sm px-3 py-2"
            disabled={busy}
            onClick={onCancel}
            /*
              THE SAFE BUTTON TAKES FOCUS when the act cannot be undone, so the
              Enter key of somebody who opened this by muscle memory does the
              harmless thing. On a spend it is the other way round: that is a
              decision they came here to make, not one to be protected from.
            */
            autoFocus={tone === "destructive"}
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            className={`${tone === "destructive" ? "k-btn-crit" : "k-btn"} text-sm px-3 py-2`}
            disabled={busy}
            onClick={onConfirm}
            autoFocus={tone !== "destructive"}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
