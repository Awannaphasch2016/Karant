# Report handles — how a published report is spoken about

Applies to every report, brief or board published for a person to answer:
the pages that come out of `explain-visually`, `before-after`, `report-visually`
and the decision briefs governed by [decision-briefs.md](decision-briefs.md).

---

## The rule

**Every published report declares a short handle, and every item on it is
addressed `HANDLE-n`.** The handle is unique across all reports, so an item's
address never collides with anything else in flight.

```
FT-1   the dead labels          ← "eff-tee one"
FT-2   two laps
FT-3   the capture that captured nothing
FT-4   written against a guess
```

Two properties, and both are load-bearing:

- **Speakable.** Two to four letters, pronounceable as letters or as a word.
  The reader is often dictating, and "the third entry, the one about the
  capture tool" is what a person says when there is nothing shorter to say.
- **Globally unique, not page-local.** `1 · 2 · 3 · 4` is page-local, and the
  agent is simultaneously holding its own numbered list of five rulings, three
  lanes and ten refactor moves. A bare number is ambiguous across those; a
  handle is not.

Handles are registered in [docs/record/report-handles.md](../docs/record/report-handles.md)
as they are minted — one line per report, with its address and date. Registering
is what makes uniqueness checkable rather than hoped for.

## This does not replace names

[self-describing-references.md](self-describing-references.md) forbids making a
reader resolve an index the writer invented: *"Options in a decision get names,
never letters."* That still holds, and this rule sits underneath it rather than
against it.

**The name carries the meaning; the handle is only an address.** So every item
wears both, always together on first use — `FT-1 · the dead labels` — and the
prose that follows uses the name. A handle alone in a sentence, standing where
the name should be, is the failure the other rule is about and is still wrong.

The distinction is who is speaking. **The page writes names.** **The reader may
answer with handles**, because typing or saying four letters is cheap and
finding the exact section title again is not. The handle exists to make the
reply cheap, never to make the page terse.

## Why

Stated by Anak on 2026-08-31, dictating a reply to a four-item report while
three agent lanes were running:

> "when I'm trying to refer this to you, I'm using my voice, right? And so
> there is no index to each of these things. There's a section name… if there
> is index for this report, for example, that possibly could be unique to the
> report so it doesn't clash with anything. Because you are doing the work at
> the moment as well, and I don't want it to kind of steer you in a wrong way
> because I talk about point one, which you also have your own point one that
> you're solving."

The collision is the point. A report is read while work is in flight, and the
agent's own working list is numbered too. `1` meant one thing on the page and a
different thing in the agent's head, and nothing in either surface said which
was which. The handle removes the ambiguity at the cost of two letters.

## Details

- **Mint the handle from the report's own subject**, not from a counter — a
  sequence number would carry no meaning and would still need looking up.
- **A handle is never reused**, even after the report it belongs to is answered
  and closed. A stale reference should resolve to the right dead page rather
  than to a live wrong one.
- **A republish keeps its handle.** The address survives revisions, exactly as
  the URL does.
- **Sub-items get a letter**: `FT-1a`, `FT-1b`. Choices inside an item keep
  their names and take no handle — a reply is "FT-1, delete them", which is an
  address plus a name, and needs nothing else.

- **CS** — "Group C Under Load" (2026-09-08): scenario stress-test of the
  deferred semantic-space candidates; findings CS-1…CS-10 feed the next
  station-8 sitting.
