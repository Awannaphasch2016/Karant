"use client";

/**
 * The request, as the chain's heading — clamped, with a way to read all of it.
 *
 * A chain's identity IS its request, so it stays the h1. But the request became
 * editable and up to twenty-five lines on 2026-08-22, and an unclamped h1 is
 * then a page of bold text before anything about the chain appears.
 *
 * The first version clamped it and put the whole thing in a `title` attribute.
 * That is not a control: a tooltip does not exist on a touch screen, cannot be
 * scrolled, and showing three paragraphs in one is unreadable where it works at
 * all. A person who wants the rest has to be able to ASK for the rest.
 *
 * `whitespace-pre-wrap` in both states, because the request now carries
 * paragraphs and the `--- Clarifications ---` block. Collapsing those newlines
 * turns a structured request into one long sentence.
 */

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/provider";

export function ChainRequest({ text }: { text: string }) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    /*
      MEASURED ONLY WHILE CLAMPED.

      An expanded element always reports scrollHeight === clientHeight, so
      re-measuring after expanding would decide the text does not overflow and
      remove the very control holding it open. The reading is kept from the
      clamped state instead.
    */
    if (expanded) return;
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [text, expanded]);

  return (
    <div className="mt-2">
      <h1
        ref={ref}
        className={
          /*
            A MEASURE, kept when the page went full width on 2026-09-14.

            Everything else on this page benefits from a wide window; a
            paragraph does not. Unclamped, the request set itself 200-odd
            characters to the line on a wide monitor, which is roughly three
            times the length an eye tracks back from reliably. The cap is on the
            TEXT, not on the page, so the stage bar and the station tables keep
            the full width they were widened for.
          */
          "text-xl font-bold leading-snug whitespace-pre-wrap max-w-[68ch]" +
          (expanded ? "" : " line-clamp-3")
        }
      >
        {text}
      </h1>
      {/* The control appears only when there is something hidden. A "see more"
          on text that is already whole is a button that does nothing. */}
      {overflows && (
        <button
          type="button"
          className="k-btn-ghost text-xs px-3 py-1.5 mt-2"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? t("chains.seeLess") : t("chains.seeMore")}
        </button>
      )}
    </div>
  );
}
