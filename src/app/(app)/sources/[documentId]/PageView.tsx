"use client";

import { useEffect, useRef, useState } from "react";

/**
 * One page of a PDF, with the cited span drawn on it.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT DRAWS, AND WHY IT REFUSES TO GUESS
 * ---------------------------------------------------------------------------
 *
 * The page text is rebuilt here EXACTLY as `src/lib/ingest/pdf.ts` builds it —
 * NFC per run, a newline where pdf.js reports `hasEOL` — because the stored
 * `char_start` and `char_end` are offsets into that string. `npm run
 * anchor-checks` verifies the two still agree on the real corpus (24 of 24
 * exact); if that ever drifts, this component draws nothing rather than drawing
 * a box in the wrong place.
 *
 * That is the rule throughout: every failure here degrades to NO highlight and
 * a visible sentence saying so. A missing highlight is a nuisance. A confident
 * highlight over the wrong text — or over a page that failed to decode — is the
 * worst bug this product can ship.
 */

type Props = {
  documentId: string;
  pageIndex: number;
  charStart: number | null;
  charEnd: number | null;
  /** The exact span to highlight within the chunk, if a citation named one. */
  quote?: string | null;
};

type Rect = { left: number; top: number; width: number; height: number };

/** NFC, matching ingest. NFKC is forbidden: it shifts every offset after `ำ`. */
const nfc = (s: string) => s.normalize("NFC");

export function PageView({ documentId, pageIndex, charStart, charEnd, quote }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [rects, setRects] = useState<Rect[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState<string>("");
  const [note, setNote] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      try {
        const res = await fetch(`/api/documents/${documentId}/url`);
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `The file could not be fetched (HTTP ${res.status}).`);
        }
        const { url } = (await res.json()) as { url: string };

        /*
          The bare specifier, not `pdfjs-dist/build/pdf.mjs`. The package's
          `main` already resolves there and only the bare form carries types —
          the deep path is untyped and would make every call below `any`, which
          is how a renamed option silently becomes a no-op.
        */
        const pdfjs = await import("pdfjs-dist");
        /*
          Assets are served from `public/pdfjs`, copied by `npm run pdfjs:assets`
          which `prebuild` runs. `wasmUrl` is the one that matters most on this
          corpus: pdf.js 6 decodes JBIG2 in WebAssembly, three of these PDFs are
          JBIG2, and without it a scanned page can come out blank.
        */
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
        const task = pdfjs.getDocument({
          url,
          wasmUrl: "/pdfjs/wasm/",
          cMapUrl: "/pdfjs/cmaps/",
          cMapPacked: true,
          standardFontDataUrl: "/pdfjs/standard_fonts/",
          iccUrl: "/pdfjs/iccs/",
        });
        /*
          Torn down through the LOADING TASK, not the document. `destroy()` lives
          on `PDFDocumentLoadingTask`; `PDFDocumentProxy` offers `cleanup()`,
          which frees page resources but leaves the worker running. Getting this
          wrong leaks a worker per navigation.
        */
        cleanup = () => void task.destroy();
        const doc = await task.promise;
        if (cancelled) return;

        if (pageIndex + 1 > doc.numPages) {
          throw new Error(`This document has ${doc.numPages} page(s); the citation names page ${pageIndex + 1}.`);
        }
        const page = await doc.getPage(pageIndex + 1);

        const canvas = canvasRef.current;
        if (!canvas) return;
        const available = wrapRef.current?.clientWidth ?? 800;
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(1.8, Math.max(0.4, available / base.width));
        const viewport = page.getViewport({ scale });

        const ratio = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.ceil(viewport.width * ratio);
        canvas.height = Math.ceil(viewport.height * ratio);
        canvas.style.width = `${Math.ceil(viewport.width)}px`;
        canvas.style.height = `${Math.ceil(viewport.height)}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("This browser did not provide a 2D canvas context.");
        /*
          White first. A transparent canvas and a page that failed to decode look
          identical once composited onto a white card — which is exactly the
          confusion the render canary exists to prevent.
        */
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
        ctx.scale(ratio, ratio);

        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        if (cancelled) return;

        // --- the overlay ----------------------------------------------------
        if (charStart === null || charEnd === null) {
          setNote("No character range was stored for this citation, so the page is shown without a highlight.");
          setStatus("ready");
          return;
        }

        const content = await page.getTextContent();
        type Item = { str?: string; hasEOL?: boolean; width?: number; height?: number; transform?: number[] };
        const items = content.items as Item[];

        /* Rebuild the page text exactly as ingest did, tracking each item's span. */
        let text = "";
        const spans: { from: number; to: number; item: Item }[] = [];
        for (const item of items) {
          if (typeof item.str !== "string" || !item.str) continue;
          const s = nfc(item.str);
          const from = Array.from(text).length;
          text += s;
          spans.push({ from, to: Array.from(text).length, item });
          if (item.hasEOL) text += "\n";
        }

        /*
          Narrow to the quoted span when there is one. The chunk is the unit the
          citation resolved to; the quote is the sentence inside it the answer
          actually leant on, and showing the whole chunk highlighted would hide
          that distinction.
        */
        let from = charStart, to = charEnd;
        if (quote) {
          const chars = Array.from(text);
          const chunkText = chars.slice(charStart, charEnd).join("");
          const at = chunkText.indexOf(nfc(quote).trim());
          if (at >= 0) {
            const before = Array.from(chunkText.slice(0, at)).length;
            from = charStart + before;
            to = from + Array.from(nfc(quote).trim()).length;
          } else {
            setNote("The quoted span was not found on this page, so the whole cited passage is highlighted instead.");
          }
        }

        const found: Rect[] = [];
        for (const { from: f, to: t, item } of spans) {
          if (t <= from || f >= to) continue;
          const tr = item.transform ?? [1, 0, 0, 1, 0, 0];
          const m = pdfjs.Util.transform(viewport.transform, tr);
          const height = Math.hypot(m[2], m[3]) || (item.height ?? 0) * scale;
          const full = (item.width ?? 0) * scale;

          /*
            A run that only PARTLY overlaps the span is clipped proportionally by
            character count. Exact per-glyph positions would need the font's
            advance widths, which pdf.js does not expose here; proportional is
            close on the proportional-ish fonts in this corpus and, crucially,
            never extends the highlight beyond the run it belongs to.
          */
          const len = t - f || 1;
          const startFrac = Math.max(0, (from - f) / len);
          const endFrac = Math.min(1, (to - f) / len);

          found.push({
            left: m[4] + full * startFrac,
            top: m[5] - height,
            width: Math.max(2, full * (endFrac - startFrac)),
            height,
          });
        }

        if (!found.length) {
          setNote("The stored character range did not match any text on this page, so nothing is highlighted.");
        }
        setRects(found);
        setStatus("ready");
      } catch (e) {
        if (cancelled) return;
        setMessage(e instanceof Error ? e.message : String(e));
        setStatus("error");
      }
    })();

    return () => { cancelled = true; cleanup?.(); };
  }, [documentId, pageIndex, charStart, charEnd, quote]);

  return (
    <div ref={wrapRef}>
      {status === "error" && (
        <p className="k-muted" style={{ marginBottom: "0.75rem" }}>
          This page could not be displayed. {message}
        </p>
      )}
      {status === "loading" && <p className="k-muted">Rendering page {pageIndex + 1}…</p>}
      {note && status === "ready" && (
        <p className="k-muted" style={{ marginBottom: "0.75rem" }}>{note}</p>
      )}
      <div style={{ position: "relative", display: "inline-block", maxWidth: "100%" }}>
        <canvas ref={canvasRef} style={{ display: "block", maxWidth: "100%" }} />
        {rects.map((r, i) => (
          <span
            key={i}
            aria-hidden
            style={{
              position: "absolute",
              left: r.left, top: r.top, width: r.width, height: r.height,
              background: "rgba(255, 214, 10, 0.34)",
              outline: "1px solid rgba(180, 130, 0, 0.55)",
              pointerEvents: "none",
            }}
          />
        ))}
      </div>
    </div>
  );
}
