# Decision needed: an Anthropic API key for the answer path

**Raised 2026-08-03.** For discussion with your partner. Nothing is blocked
today — the product answers questions without this — but the answers are
weaker in a specific, measurable way, and the gap does not close by itself.

---

## The one-paragraph version

Karant's promise is that every answer resolves to a page, clause or cell in a
real file. Anthropic's API has a feature built for exactly that — **native
citations** — where you attach documents to a request and the API returns, for
each sentence, which document it came from *and the exact character range*.
We built the answer path on it.

**Measured on 2026-08-03: that feature does not come back through OpenRouter.**
We now have a fallback that recovers most of the value. What it cannot recover
is the exact character position, and that position is what a future feature —
clicking a citation and seeing the sentence highlighted on the page — depends
on.

---

## Correction to an earlier reading of this (2026-08-03, same day)

The first version of this note was right about the conclusion and wrong about
the mechanism, which matters because the mechanism is what option 2 costs.

It is not only that the citation metadata is stripped. **A document loses its
identity as an attached source.** Its text still reaches the model — the probe
below proves that — but it arrives as ordinary message text rather than as
something the model understands it was given to cite. With one short document
that is invisible: the model simply answers. With eight real corpus extracts it
is not. Asked a question with eight documents attached, the model said:

> "You have not provided any delivery documents… what you have pasted is a
> fragmentary extract… It is part of your question, not part of my source
> material."

It then refused, correctly, by its own reading of the request. Four live runs
refused for that reason alone, and the missing citations were downstream of it:
there was nothing the model considered a source, so there was nothing to cite.

**Fixed.** On the OpenRouter route the evidence is now sent as explicitly
labelled source text, which the model treats as material to answer from. The
answer path works end to end: measured on the real corpus, **8 valid citations,
0 dropped**, English prose quoting verbatim Thai, at $0.013 per answer.

So option 2 below is not "the same answers with less precision". It needed a
different request shape, which has now been built and measured.

**One check here reported the opposite, and was believed for a while.** An
earlier build of the live probe printed `NATIVE CITATIONS THROUGH THIS
TRANSPORT: WORK — 6 returned` while the citations it counted had come from the
fallback. It could not have printed anything else, because it counted validated
citations without checking which path produced them. The verdict now reads
`citationSource`, which is set where the branch is taken.

## What was measured, and how

Isolated from everything else: one short document, one question it plainly
answers, sent through OpenRouter's Anthropic-shaped endpoint with citations
enabled.

```
openrouter /api/v1/messages    200   blocks=1   citations=0
  model replied: "According to Clause 7.3, backups must be retained for
                  not less than 24 months…"
```

The model **read the document** and answered from it. The `citations` array
came back **empty**. So the document is forwarded and the citation metadata is
not.

This was not a one-off or a corpus problem — two earlier live runs against the
real corpus returned zero citations too, but both were inconclusive because the
model had declined to answer. The isolated probe removes that doubt.

**Re-run from scratch after the fix, and reproduced exactly**: `HTTP 200`,
one text block, `citations=0`, and the model again answered "not less than 24
months" from the attached clause. Same result, written independently of the
first probe — so this is a property of the transport, not of one script.

**Not yet tested: Anthropic direct.** We have no `ANTHROPIC_API_KEY`, which is
the whole reason for this note. It is expected to work — native citations are
Anthropic's own feature, documented and stable — but *expected* is not
*measured*, and this file should be updated when it is.

---

## What we lose, precisely

| | native citations | our fallback |
|---|---|---|
| Names the source document | yes | yes |
| Verifies the quote is really in it | yes | **yes** |
| Refuses to quote non-quotable text | yes | **yes** |
| Exact character offsets | **yes** | **no** |
| Highlight the exact span on a page | yes | no — chunk only |

The fallback asks the model to wrap every quoted span in guillemets `« »`, then
checks each span against the retrieved passages. A quote that is not in the
evidence is **dropped**, exactly as with native citations.

Two rules were got wrong before the corpus explained itself, and both are worth
knowing because they describe your documents rather than the code:

- refusing any span found in more than one PASSAGE dropped four good citations
  out of six — the test-case workbooks repeat the same expected-result text down
  many rows
- refusing any span found in more than one DOCUMENT dropped all of them — this
  corpus files the same test suite twice, once as a test report and again as a
  UAT report

The rule is now **distinctiveness**: a substantial span cites *every* document
containing it (a clause in two files is a stronger answer, and you should see
both), while a span under twelve characters appearing in several documents is
refused because it identifies none.

So the safety property is intact: **a fabricated citation still cannot reach the
screen.** What is lost is precision — we can say "this came from page 12 of this
file" but not "these 40 characters on page 12".

The guillemets were chosen by measurement, not taste: they appear in **zero**
of our 2,027 corpus chunks, while ordinary quote marks appear in 514 and Thai
quotation marks in 136. Either of those would have split real passages.

---

## Why this matters beyond precision

One S5 acceptance criterion says: *"Clicking a citation on a text-layer PDF
highlights the exact span."* Without character offsets that is not directly
achievable — we would have to re-locate the quote inside the page ourselves,
which is more code and a new class of bug (the same sentence appearing twice on
a page).

It also compounds with something already known: **scanned pages have no
coordinates either**, because Azure Document Intelligence is not configured. So
on the current setup, a scanned page has neither coordinates nor offsets.

---

## The options

**1. Get an Anthropic API key, use it for the answer step only.**
Everything else — OCR, captioning, extraction — stays on OpenRouter. Only the
final answer call goes direct, because it is the only step that needs
citations.
*Cost:* the answer step is a small share of spend; measured live answer calls
run about **$0.003–$0.009 each**. Volume, not unit price, is the question.
*Consequence:* a second vendor relationship and a second key to hold.
*Note:* the customer acknowledgement recorded for OpenRouter (migration 0023)
covers OpenRouter. Adding Anthropic direct means a **different** third party in
the path, and the same disclosure question arises.

**2. Stay on OpenRouter, accept chunk-level citations.**
No new vendor, no new key, no new disclosure. Answers still cite real
documents and fabricated quotes are still dropped. Span highlighting becomes a
"find this quote on the page" feature we build ourselves, or is cut.

**3. Both, chosen per organisation.** Already how the code works — the answer
result records `citationSource: "native" | "quoted-spans"`, so an answer never
claims precision it does not have. An org with a direct key gets exact spans;
an org without gets chunk-level ones.

---

## What is already built either way

- The fallback, tested, including that a quote matching nothing is dropped and
  that a transcription is refused as a quotation
- `citationSource` on every answer, so the interface can show what it actually
  has rather than implying offsets it lacks
- The prompt asks for guillemets on **every** transport, so behaviour does not
  change shape when the route changes

**No code change is needed to adopt option 1** beyond setting the key and
pointing the `answer` component at the direct model — the catalogue already
carries `claude-sonnet-5` and `claude-opus-5` on the direct route.

---

## Recommendation

**Option 3, defaulting to the fallback.** It is the honest default: it works on
the transport you already pay for, and it never overstates what it knows. Add a
direct key when span highlighting becomes something a client asks for, rather
than before.

The thing worth deciding *now* is not the key — it is whether "clicking a
citation highlights the exact span" is a promise you want to make in Phase 1.
If it is, the key is the cheapest way there. If it is not, this stays a note.
