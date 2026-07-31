#!/usr/bin/env python3
"""
S0 · Measurement 1 — the text-layer split.

The single most valuable half-day in the whole plan. It decides whether OCR
costs ~$0.68 or ~$5.00 per project, and it costs nothing to obtain.

The routing rule this measures:

    A PDF page yielding >= THRESHOLD characters of extractable text is parsed
    in-process and already carries exact character coordinates. Only pages with
    no usable text layer need a paid OCR vendor.

Routing on "does this PDF have a DOCX twin?" instead would send hundreds of
pages that already have coordinates to a paid vendor, and then discard those
coordinates — a pdf_ocr anchor cannot carry character offsets.

Usage:
    python scripts/s0-text-layer.py <corpus-root> [<corpus-root> ...]
                                    [--threshold 40]
                                    [--out artifacts/s0-text-layer.json]

Nothing is hardcoded: pass the roots you want measured. Re-run it against a
customer corpus and the same numbers come out for that customer.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import datetime, timezone
from pathlib import Path

# The Windows console defaults to cp1252, which cannot encode Thai. Printing a
# Thai filename raises UnicodeEncodeError and kills the run halfway through the
# report — after the work is done but before anything is written. Reconfigure
# before the first print, not after.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass

try:
    from pypdf import PdfReader
    import pypdf
except ImportError:  # pragma: no cover
    sys.exit("pypdf is not installed.  pip install pypdf")

# pypdf emits one warning per recovered xref entry. The 141-page user manual
# alone produces 80+ of them, which buries the report. They are expected on
# scanner output and are not errors — a genuinely unreadable file raises
# instead, and that is caught per file below.
logging.getLogger("pypdf").setLevel(logging.ERROR)


# Azure Document Intelligence prebuilt-layout, S0 tier, list price.
# Kept as a named constant so the cost line is auditable rather than a magic
# number buried in an f-string.
USD_PER_PAGE_OCR = 10.0 / 1000.0


def has_font_objects(page) -> bool:
    """
    A page that declares no font objects cannot be rendering text — it is an
    image. This corroborates a zero-character extraction: without it, an
    extractor bug and a genuine scan look identical.
    """
    try:
        resources = page.get("/Resources")
        if resources is None:
            return False
        fonts = resources.get_object().get("/Font")
        if fonts is None:
            return False
        return len(fonts.get_object().keys()) > 0
    except Exception:
        # Unreadable resource dict is not evidence either way. Say so by
        # treating it as "fonts present" so the page is not miscounted as a
        # scan on the strength of a parser failure.
        return True


def measure_pdf(path: Path, threshold: int) -> dict:
    result = {
        "file": str(path),
        "name": path.name,
        "pages": 0,
        "pages_with_text": 0,
        "pages_scan_only": 0,
        "pages_no_fonts": 0,
        "scan_only_page_numbers": [],
        "chars_total": 0,
        "error": None,
    }
    try:
        reader = PdfReader(str(path))
    except Exception as exc:
        result["error"] = f"{type(exc).__name__}: {exc}"
        return result

    result["pages"] = len(reader.pages)
    for i, page in enumerate(reader.pages, start=1):
        try:
            text = page.extract_text() or ""
        except Exception as exc:
            # A page that cannot be parsed is NOT automatically a scan. Record
            # it as an error so it is investigated rather than silently counted.
            result["error"] = result["error"] or f"page {i}: {type(exc).__name__}"
            text = ""

        n = len(text.strip())
        result["chars_total"] += n
        if n >= threshold:
            result["pages_with_text"] += 1
        else:
            result["pages_scan_only"] += 1
            result["scan_only_page_numbers"].append(i)
        if not has_font_objects(page):
            result["pages_no_fonts"] += 1

    return result


def main() -> int:
    ap = argparse.ArgumentParser(description="S0 · measure the PDF text-layer split")
    ap.add_argument("roots", nargs="+", help="one or more directories to walk for PDFs")
    ap.add_argument("--threshold", type=int, default=40,
                    help="characters below which a page counts as scan-only (default 40)")
    ap.add_argument("--out", default="artifacts/s0-text-layer.json",
                    help="where to write the JSON report")
    args = ap.parse_args()

    pdfs: list[Path] = []
    for root in args.roots:
        rp = Path(root)
        if not rp.exists():
            print(f"  SKIP  root does not exist: {root}", file=sys.stderr)
            continue
        pdfs.extend(sorted(rp.rglob("*.pdf")))

    if not pdfs:
        print("No PDFs found under the given roots.", file=sys.stderr)
        return 1

    print(f"pypdf {pypdf.__version__} · threshold {args.threshold} chars · {len(pdfs)} PDFs\n")

    files = [measure_pdf(p, args.threshold) for p in pdfs]

    tot_pages = sum(f["pages"] for f in files)
    tot_text = sum(f["pages_with_text"] for f in files)
    tot_scan = sum(f["pages_scan_only"] for f in files)
    tot_nofont = sum(f["pages_no_fonts"] for f in files)
    errors = [f for f in files if f["error"]]

    # Per-file table, scan-heavy first — those are the files that cost money.
    print(f"{'scan':>5} {'text':>5} {'pages':>6}  file")
    print("-" * 78)
    for f in sorted(files, key=lambda x: -x["pages_scan_only"]):
        if f["pages_scan_only"] == 0:
            continue
        print(f"{f['pages_scan_only']:>5} {f['pages_with_text']:>5} {f['pages']:>6}  {f['name'][:56]}")

    pct = (tot_scan / tot_pages * 100) if tot_pages else 0.0
    print("-" * 78)
    print(f"{tot_scan:>5} {tot_text:>5} {tot_pages:>6}  TOTAL across {len(files)} PDFs")
    print()
    print(f"  scan-only pages      {tot_scan} of {tot_pages}  ({pct:.1f}%)")
    print(f"  pages with no fonts  {tot_nofont}   (corroborates the scan count)")
    print(f"  OCR cost, gated      ${tot_scan * USD_PER_PAGE_OCR:.2f}")
    print(f"  OCR cost, ungated    ${tot_pages * USD_PER_PAGE_OCR:.2f}   <- what twin-based routing would bill")
    if tot_pages:
        print(f"  saving from the gate ${(tot_pages - tot_scan) * USD_PER_PAGE_OCR:.2f}"
              f"  ({(tot_pages - tot_scan) / tot_pages * 100:.0f}% of pages never need OCR)")

    if errors:
        print(f"\n  {len(errors)} file(s) reported a parse error — investigate before trusting their counts:")
        for f in errors:
            print(f"    {f['name'][:60]}  {f['error']}")

    report = {
        "measured_at": datetime.now(timezone.utc).isoformat(),
        "pypdf_version": pypdf.__version__,
        "threshold_chars": args.threshold,
        "roots": args.roots,
        "totals": {
            "pdf_files": len(files),
            "pages": tot_pages,
            "pages_with_text": tot_text,
            "pages_scan_only": tot_scan,
            "pages_no_fonts": tot_nofont,
            "scan_only_pct": round(pct, 2),
            "ocr_usd_gated": round(tot_scan * USD_PER_PAGE_OCR, 4),
            "ocr_usd_ungated": round(tot_pages * USD_PER_PAGE_OCR, 4),
        },
        "files": files,
    }

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\n  report written to {out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
