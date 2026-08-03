import { readZipEntries, extractZipEntry } from "../zip.ts";
import type { CandidateImage } from "./cascade.ts";
import { loadPdfjs } from "../pdfjs-runtime.ts";

/**
 * Read every embedded image out of a document — FOR MEASUREMENT ONLY.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS IS FOR, AND THE LINE IT DOES NOT CROSS
 * ---------------------------------------------------------------------------
 *
 * SPRINTS.md S4 asks for the filter cascade's real reduction, **per stage, on
 * the 56-file corpus**. That needs image BYTES and nothing else — no bounding
 * box, no page geometry, no anchor.
 *
 * PHASE-1 §7 step 9 says: *"Get embedded images from Azure DI itself by passing
 * `output=figures` … **Never** lift the one-image-per-page XObject: on the
 * ทุ่นทะเล TOR the image sits at y-offset 502.4 under a clip path, so
 * XObject-derived bboxes are wrong by more than half a page."*
 *
 * Read carefully, that prohibition is about **bboxes**, and its stated reason is
 * bboxes. It rules out anchoring a CITATION to an XObject-derived position — it
 * does not rule out reading bytes to count them. This module produces no
 * anchors and no citations, and the images it returns must not become indexed
 * captions: a caption anchored to the wrong half of a page is worse than none.
 *
 * So: **measurement here, production figures from Azure.** The type carries no
 * anchor field at all, which is the cheapest way to keep that true.
 *
 * ---------------------------------------------------------------------------
 * OOXML HAS NO SUCH PROBLEM
 * ---------------------------------------------------------------------------
 *
 * `.docx`, `.xlsx` and `.pptx` store images as discrete files under
 * `word/media/`, `xl/media/` and `ppt/media/`. They are whole images, not
 * clipped placements, and reading them raises none of the geometry questions a
 * PDF XObject does. Measured on this corpus: **215 images across 26 files**.
 */

/** Where an image came from, for the per-stage report. Never an anchor. */
export type HarvestedImage = CandidateImage & {
  source: "ooxml_media" | "pdf_xobject";
  /** The zip entry or XObject name, so a surprising result can be traced back. */
  origin: string;
  /**
   * Set for PDF XObjects: pdf.js hands back RAW pixels, and they are kept raw.
   *
   * The first version re-encoded every one to PNG so `sharp` could decode it
   * again, and spent six minutes on a single 141-page manual doing it. A
   * histogram and two downsamples are arithmetic over the bytes already in
   * hand — see `factsFromRaw`.
   */
  raw?: { width: number; height: number; channels: 1 | 3 | 4 };
};

const MEDIA = /\/media\/[^/]+\.(png|jpe?g|gif|bmp|tiff?)$/i;

/**
 * How long to give pdf.js to finish parsing an image it has started on.
 *
 * Deliberately small and deliberately bounded. The failure this guards is a
 * race — `getOperatorList()` returns before every object is ready — not the
 * unparseable case, where waiting is infinite and pointless.
 */
const OBJ_RETRIES = 8;
const OBJ_RETRY_MS = 120;

/**
 * Images embedded in an OOXML container.
 *
 * `.emf` and `.wmf` are deliberately excluded: they are Windows metafile vector
 * formats that `sharp` cannot decode, so every one would arrive at the cascade
 * as an unreadable image and be dropped with a decoder error. Counting them as
 * "filtered" would inflate the reduction with files that were never candidates.
 */
export async function harvestOoxml(blob: Blob, documentId: string): Promise<HarvestedImage[]> {
  let entries;
  try {
    entries = await readZipEntries(blob);
  } catch {
    return [];                        // not a zip, or a broken one
  }

  const out: HarvestedImage[] = [];
  let index = 0;
  for (const entry of entries) {
    if (!MEDIA.test(entry.path)) continue;
    try {
      const bytes = new Uint8Array(await (await extractZipEntry(blob, entry)).arrayBuffer());
      out.push({
        id: `${documentId}:ooxml:${index}`,
        documentId,
        // OOXML gives no page for an embedded image. Reported as -1 rather than
        // 0, so nothing downstream mistakes it for "page one".
        pageIndex: -1,
        imageIndex: index,
        bytes,
        source: "ooxml_media",
        origin: entry.path,
      });
      index++;
    } catch {
      // A single unreadable entry must not abandon the rest of the document.
    }
  }
  return out;
}

/**
 * Images drawn on a PDF's pages, via pdf.js.
 *
 * `paintJpegXObject` does NOT exist in pdfjs-dist 6 — only
 * `paintImageXObject`, `paintInlineImageXObject` and `paintImageMaskXObject`.
 * Measured while writing this; a version check written from older docs would
 * silently find nothing.
 *
 * Inline images are counted but not returned: `objs.get()` has no name to
 * resolve them by, and a count is what the cascade measurement needs.
 */
export async function harvestPdf(
  bytes: Uint8Array,
  documentId: string,
  opts: { maxPages?: number } = {},
): Promise<{
  images: HarvestedImage[];
  inlineSkipped: number;
  unresolved: number;
  /**
   * The PDF's real page count.
   *
   * Returned because `images.length` IS NOT IT and was being used as if it were.
   * A scanned page routinely carries more than one image XObject — one document
   * in this corpus has two per page — so the image count ran at 2x the page
   * count, and the caller wrote that into `documents.page_count`. It then read
   * back as a document half of which had never been transcribed.
   *
   * It cost $0.0851 to re-buy a document that was already complete, and the two
   * numbers are never interchangeable. Hence this field.
   */
  pageCount: number;
}> {
  /*
    Loaded through `pdfjs-runtime`, which supplies `wasmUrl` and teaches `fetch`
    the `file:` scheme. Without both, pdf.js cannot initialise its JBIG2 decoder
    and every JBIG2 image on a page fails to resolve — measured on this corpus
    as 40 of 80 XObjects silently dropped from a scanned SOW, which is how OCR
    came to be sent 40 blank pages. See that module's header.
  */
  const { pdfjs, docParams } = await loadPdfjs();
  const task = pdfjs.getDocument({ data: bytes, useSystemFonts: false, ...docParams });
  const doc = await task.promise;

  const images: HarvestedImage[] = [];
  let inlineSkipped = 0;
  /** Image XObjects pdf.js had not parsed — counted, never waited on. */
  let unresolved = 0;
  const pages = Math.min(doc.numPages, opts.maxPages ?? doc.numPages);

  try {
    for (let p = 1; p <= pages; p++) {
      const page = await doc.getPage(p);
      const ops = await page.getOperatorList();

      const names: string[] = [];
      for (let i = 0; i < ops.fnArray.length; i++) {
        const fn = ops.fnArray[i];
        if (fn === pdfjs.OPS.paintImageXObject) names.push(String(ops.argsArray[i][0]));
        else if (fn === pdfjs.OPS.paintInlineImageXObject) inlineSkipped++;
      }

      for (const name of names) {
        try {
          /*
            ASK BEFORE WAITING.

            `objs.get(name, cb)` resolves only for objects pdf.js has already
            parsed. For anything it has not, THE CALLBACK NEVER FIRES — so a
            timeout is the only way out, and the wait is pure loss.

            Measured on the 141-page manual: pdf.js itself is fast (20–27 ms a
            page) but roughly a thousand image XObjects never resolve, and at a
            10-second timeout each that is over three hours for one document.
            The whole corpus measurement appeared to hang; it was waiting.

            `objs.has()` answers immediately. An unresolved object is counted
            and skipped, which is honest — it is an image the measurement could
            not read, not an image that was filtered out.
          */
          /*
            A SHORT, BOUNDED WAIT — not the open-ended one that cost hours.

            `getOperatorList()` starts parsing but does not finish it for every
            object, so `has()` can be false a moment before it becomes true.
            Measured on the corpus: one SOW yielded 0 of 80 page images with no
            wait at all, and its pages are exactly the ones that need
            transcribing.

            Bounded at a few short retries. An object that is still unparsed
            after that is counted and skipped — the failure mode this replaces
            is a callback that NEVER fires, and no amount of waiting fixes it.
          */
          if (!page.objs.has(name)) {
            for (let attempt = 0; attempt < OBJ_RETRIES && !page.objs.has(name); attempt++) {
              await new Promise((r) => setTimeout(r, OBJ_RETRY_MS));
            }
          }
          if (!page.objs.has(name)) { unresolved++; continue; }

          const obj = page.objs.get(name) as
            { width: number; height: number; data?: Uint8Array; kind?: number } | null;
          if (!obj?.data || !obj.width || !obj.height) { unresolved++; continue; }

          // `kind` 1 = greyscale, 2 = RGB, 3 = RGBA.
          const channels = (obj.kind === 1 ? 1 : obj.kind === 2 ? 3 : 4) as 1 | 3 | 4;
          images.push({
            id: `${documentId}:pdf:${p - 1}:${images.length}`,
            documentId,
            pageIndex: p - 1,
            imageIndex: images.length,
            bytes: obj.data,
            source: "pdf_xobject",
            origin: `page ${p} ${name}`,
            raw: { width: obj.width, height: obj.height, channels },
          });
        } catch {
          // One unreadable XObject must not abandon the page or the document.
        }
      }
      page.cleanup();
    }
  } finally {
    // destroy() is on the LOADING TASK, not the proxy. Skipping it leaks a
    // worker per PDF.
    await task.destroy();
  }

  return { images, inlineSkipped, unresolved, pageCount: doc.numPages };
}
