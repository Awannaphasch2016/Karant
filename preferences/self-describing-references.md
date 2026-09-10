# Self-describing references

Applies to everything written for a human to read — chat replies, generated
pages, briefs, issue bodies, handoff docs, commit messages.

---

## The rule

**Every reference names itself at the point of use.** The reader must never
have to look up a number, letter or index that the writer invented earlier in
order for a sentence to mean something.

| Don't write | Write |
|---|---|
| "classes go 4 → 5" | "a fifth kind of edge, beside Bound, HUMAN, Retry and UNBOUND" |
| "the states stay at 8" | "the states a unit passes through are untouched" |
| "answer `Q1 a · Q2 c`" | "answer `own class · annotate`" |
| "slice 3 comes next" | "the render slice — the one that refreshes the shared view — comes next" |
| "per R2 and R3" | "the two requirements about what to work on next and who is waiting on whom" |
| "see option (b)" | "see the *fold into HUMAN* option" |

Options in a decision get **names**, never letters. A reply the reader can
type without scrolling back up is the test.

## Why

Stated by Anak on 2026-08-09, after a page offered "Q1 a · Q2 a · Q3 c · Q4 c
· Q5 a" as a reply line and asserted "states stay at 8; classes go 4 → 5":

> when you say things like 'state stay 8, classes goes 4 -> 5' I don't
> remember what your index refer to. you often mention index which assume I
> need to remember, tbh, i don't.

An index is a pointer into a table the writer is holding and the reader is
not. Every one of them converts a sentence into a lookup task, and the cost
compounds: a page carrying five indexed decisions is five lookups before the
first judgement can be made. Worse, the reader who cannot be bothered to look
up simply guesses — so an index does not merely slow comprehension, it
silently degrades it.

Bare counts fail the same way. "Four becomes five" is only meaningful to
someone already holding the list of four; spelling the list out costs a dozen
words and removes the dependency entirely.

## Naming is not enough when the thing lives elsewhere

**A reference to something outside the current surface carries its address at
the point of mention** — a URL for a published page or a tracker issue, a path
for a file or a skill. Naming without addressing is the same offload in a
politer form: "the refusal page" is only resolvable by someone who can already
picture which of twenty pages that is.

| Don't write | Write |
|---|---|
| "already drawn on the refusal page" | "already drawn on [the before-and-after page](url) (first figure)" |
| "the scenario test found this" | "[the scenario-test report](url) catalogues it" |
| "the two open proposals" | "[#27, vendor vs lock-only](url) and [#28, a shared skills repo](url)" |
| "the glossary says otherwise" | "`CONTEXT.md` says otherwise" |

Point *into* the reference where you can — which figure, which section — so the
reader lands on the thing rather than at the top of a long page.

**When a page cites several, gather them once at the foot** with a line of
description each. A growing pile of published pages needs a table of contents
somewhere; repeating the whole index on every page is not that, but a hub page
that lists its neighbours costs little and saves a search. Stated by Anak on
2026-08-13: *"might as well hand me the link rather than expect me to search
through the mountain of docs that I don't remember the name of."*

## Where it does not apply

- **Stable public identifiers** that live outside the conversation and can be
  looked up independently: GitHub issue numbers (`#43`), migration numbers
  (`0011`), file paths, commit SHAs. These are addresses, not indices — but
  still say what they *are*: "issue #43, the CI/CD proposal", not "#43".
  **Tightened by Anak 2026-09-05: an address must also be CLICKABLE at the
  point of mention.** In chat and generated pages, an issue or PR mention is
  a markdown link — [#43, the CI/CD proposal](https://github.com/Nordize/karant/issues/43)
  — never a bare number the reader must go scroll a list to find ("that's a
  waste of human brain power and time"). Same for commits when a click could
  matter (link the commit page), and for published artifacts (the URL, not
  the title alone). File paths keep their existing `path:line` form — the
  terminal already makes those clickable. A mention is a HANDLE, not a name:
  the reader acts on it from where they read it.
- **Genuine sequences**, where the order is the information — build steps
  numbered 1–4 that must happen in that order, a numbered list read top to
  bottom in one glance. Even then, name each step as well as numbering it.

## How to check

Re-read anything before sending and look for a token — a letter, a bare
number, a short code — that a reader who skipped the last few messages could
not resolve. If resolving it requires scrolling, replace the token with the
thing it points at.

---

Added 2026-08-09.
