#!/usr/bin/env python3
"""
S0 · Measurement 2 — corpus inventory and byte-level dedupe.

Answers three questions the plan depends on, none of which should be taken on
trust:

  1. What file types actually arrive?  The upload path is built for the types
     that show up, not the types a spec imagined.
  2. How many files are byte-identical duplicates?  Dedupe runs BEFORE any paid
     call, so this number is money.
  3. How many SCAN-ONLY pages survive dedupe?  That, not the raw page count, is
     the OCR bill.

Usage:
    python scripts/s0-inventory.py <corpus-root> [<corpus-root> ...]
                                   [--text-layer-report artifacts/s0-text-layer.json]
                                   [--out artifacts/s0-inventory.json]

Pass the text-layer report and question 3 is answered too; omit it and the
script still answers 1 and 2.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass

USD_PER_PAGE_OCR = 10.0 / 1000.0
READ_CHUNK = 1 << 20  # 1 MiB — the production hasher streams too; do not slurp


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        while True:
            block = fh.read(READ_CHUNK)
            if not block:
                break
            h.update(block)
    return h.hexdigest()


def main() -> int:
    ap = argparse.ArgumentParser(description="S0 · corpus inventory and dedupe")
    ap.add_argument("roots", nargs="+")
    ap.add_argument("--text-layer-report", default="artifacts/s0-text-layer.json",
                    help="output of s0-text-layer.py, used to price the surviving scan pages")
    ap.add_argument("--out", default="artifacts/s0-inventory.json")
    args = ap.parse_args()

    files: list[Path] = []
    for root in args.roots:
        rp = Path(root)
        if not rp.exists():
            print(f"  SKIP  root does not exist: {root}", file=sys.stderr)
            continue
        files.extend(p for p in sorted(rp.rglob("*")) if p.is_file())

    if not files:
        print("No files found.", file=sys.stderr)
        return 1

    by_ext = Counter(p.suffix.lower() or "(none)" for p in files)
    by_hash: dict[str, list[Path]] = defaultdict(list)
    total_bytes = 0
    for p in files:
        try:
            by_hash[sha256_of(p)].append(p)
            total_bytes += p.stat().st_size
        except OSError as exc:
            print(f"  UNREADABLE  {p.name}: {exc}", file=sys.stderr)

    dupe_groups = {h: ps for h, ps in by_hash.items() if len(ps) > 1}
    unique = len(by_hash)
    redundant = len(files) - unique

    print(f"{len(files)} files · {unique} unique by SHA-256 · {redundant} redundant"
          f" · {total_bytes / 1_048_576:.1f} MiB on disk\n")

    print("  extension    count")
    print("  " + "-" * 24)
    for ext, n in by_ext.most_common():
        print(f"  {ext:<12} {n:>5}")

    if dupe_groups:
        print(f"\n  {len(dupe_groups)} byte-identical group(s):")
        for h, ps in sorted(dupe_groups.items(), key=lambda kv: -kv[1][0].stat().st_size):
            size = ps[0].stat().st_size
            print(f"    {size/1_048_576:>8.2f} MiB  x{len(ps)}  {h[:12]}")
            for p in ps:
                print(f"                          {p.name[:64]}")
    else:
        print("\n  no byte-identical duplicates found")

    # --- question 3: scan pages that survive dedupe --------------------------
    scan_after_dedupe = None
    tl_path = Path(args.text_layer_report)
    if tl_path.exists():
        tl = json.loads(tl_path.read_text(encoding="utf-8"))
        scan_by_file = {f["file"]: f["pages_scan_only"] for f in tl["files"]}

        # Keep exactly one representative per hash, then sum its scan pages.
        counted: set[str] = set()
        scan_after_dedupe = 0
        dropped = 0
        for h, ps in by_hash.items():
            rep = str(ps[0])
            if rep in scan_by_file and h not in counted:
                scan_after_dedupe += scan_by_file[rep]
                counted.add(h)
            for extra in ps[1:]:
                dropped += scan_by_file.get(str(extra), 0)

        raw = tl["totals"]["pages_scan_only"]
        print(f"\n  scan-only pages, raw            {raw}")
        print(f"  scan-only pages in duplicates   {dropped}")
        print(f"  scan-only pages after dedupe    {scan_after_dedupe}")
        print(f"  OCR cost after dedupe           ${scan_after_dedupe * USD_PER_PAGE_OCR:.2f}")
    else:
        print(f"\n  (no text-layer report at {tl_path} — skipping the scan-page question)")

    report = {
        "measured_at": datetime.now(timezone.utc).isoformat(),
        "roots": args.roots,
        "totals": {
            "files": len(files),
            "unique_by_sha256": unique,
            "redundant": redundant,
            "bytes": total_bytes,
            "scan_pages_after_dedupe": scan_after_dedupe,
        },
        "by_extension": dict(by_ext.most_common()),
        "duplicate_groups": [
            {"sha256": h, "count": len(ps), "bytes": ps[0].stat().st_size,
             "names": [p.name for p in ps]}
            for h, ps in dupe_groups.items()
        ],
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\n  report written to {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
