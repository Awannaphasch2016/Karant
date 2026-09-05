# HTML encoding

Applies to every standalone HTML file this repo serves or opens directly —
the artifact-style documents under `docs/diagrams/`, anything under `graphify-out/`,
and any future page of the same kind.

---

## The rule

**Every standalone HTML file begins with `<meta charset="utf-8">` on line 1.**

Generated files get it from their build tool — `tools/build-flow-doc.mjs`
prepends it. Hand-authored files carry it themselves.

## Why

A file on disk is just bytes, and nothing about the bytes announces their
encoding. `·` is stored as `C2 B7`; `ใ` as `E0 B9 83`. A browser that is not
told the encoding **guesses**, and the common fallback (Windows-1252) reads
every byte as one character — so each multi-byte sequence shatters:

| Stored | Bytes | Rendered under the wrong guess |
|---|---|---|
| `·` | `C2 B7` | `Â·` |
| `—` | `E2 80 94` | `â€”` |
| Thai text | 3 bytes/char | unreadable soup, ~3 garbage chars per real one |

Both failures were observed on 2026-08-06, in `karant-flow.html` and
`karant-agents.html` respectively.

## Why the bug hides, then appears

A browser can learn the encoding three ways, in priority order:

1. **HTTP header** — `Content-Type: text/html; charset=utf-8`. Outranks the
   meta tag, but it is the *server's* doing. Production servers usually send
   it; `python3 -m http.server` does not.
2. **The meta tag** — travels with the file: any server, `file://`, an email
   attachment. This is the one we control, hence the rule.
3. **Guessing** — the failure mode.

These documents were authored as claude.ai artifacts, and the artifact
runtime wraps pages in a skeleton that declares UTF-8 — layer 1 or 2 was
always present, so the omission cost nothing. The first time a file stood
alone behind a bare server, layer 3 took over and every non-ASCII character
broke. **The absence of a charset declaration is invisible until the file is
served some new way.** That is why the tag goes in the file even when the
current server would mask its absence.

## Details that matter

- The tag must sit within the **first 1,024 bytes** — browsers commit to a
  decoder after sniffing only the start of the file. Line 1 is the
  convention here; nothing goes before it.
- The tag **declares**, it does not convert. It only works because the files
  genuinely are UTF-8. Never "fix" mojibake by re-saving a file in another
  encoding to match a wrong label.
- A page mangled once may be cached mangled — verify a fix with a hard
  refresh (`Ctrl+Shift+R`).
- Translation layers compound the failure: Google Translate fed mojibake
  emits fluent, plausible, entirely invented sentences. If a page reads as
  grammatical nonsense, check the encoding before believing the words.

## How to check

```bash
# every standalone HTML file declares a charset (.src.html excluded —
# they are build INPUT; the tool supplies the tag to their output)
for f in docs/diagrams/*.html graphify-out/*.html; do
  case "$f" in *.src.html) continue;; esac
  head -c 1024 "$f" | grep -qi "charset" || echo "MISSING: $f"
done
```

`.src.html` files need no tag of their own — the build tool supplies it —
but the check above must pass for every built and hand-authored file.

---

Added 2026-08-06, after both observed failures were fixed.
