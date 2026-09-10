# A DSL earns its refactor by reproducing what it replaces

`src/lib/factory/v2-model.ts` holds the ten Factory V2 workflow lines as
literals — `{ id: "bug_fixing", uses: [1, 2, 4, 5, 7, 8, 9, 10, 11], … }`. That
is a work sequence written as integers in a TypeScript array: nothing validates
it, nobody outside the file can author it, and adding a line means editing code.
It is a DSL trying to be born, and it is the obvious first thing a Karant DSL
would own.

The trap is the order. A DSL built with no consumer is designed against imagined
needs, and the refactor is where you find out the abstraction was wrong — which
is the most expensive moment available. The opposite error is as bad: refactoring
first, in one movement, leaves nothing able to say whether behaviour changed.

Decided 2026-08-16: **the DSL is built first and proves itself against the code
it will replace, before any refactor.** The finish line is falsifiable and does
not require the refactor to reach it — *the DSL reproduces all ten existing
workflow lines exactly, asserted by deep equality against the current literal,
with `npm run guards` still green.* Only then are consumers repointed, at which
stage the refactor is a **deletion** — remove the literal — rather than a
rewrite.

Four named patterns, composed; none of the composition is novel, and the parts
are worth knowing separately because each is searchable:

- **Semantic Model** (Fowler, *Domain-Specific Languages*) — the model carries
  the meaning, the language is a thin veneer that populates it. Because the
  authoring surface chosen here is a typed TypeScript builder rather than a
  parsed text format, the builder *is* the population mechanism and there is no
  parser between the two.
- **Characterization Tests** (Feathers) — capture what the current code does
  before touching it. Note the word: they capture behaviour, they do not assert
  it is correct.
- **Branch by Abstraction** — old and new coexist behind a seam, so the branch
  stays deployable at every commit instead of accumulating into a big-bang swap.
- **Parallel Run** (Fowler) — both run and their outputs are compared before
  anything trusts the new one.

What makes this unusually cheap here, and therefore worth doing properly:
`v2-model.ts` is **pure static data with no I/O**, so the parallel run is not
shadow traffic or output diffing over time — it is a deep-equality assertion in a
check script, answering in milliseconds, touching neither `engine.ts` nor
`v2-loop.ts` nor any path that spends money. A second judge already exists and
was not built for this: `guards` keeps migration `0060`'s decision-point
vocabulary in step with `v2-model.ts`, so a database CHECK constraint
independently rules on whether the DSL's vocabulary is faithful.

Alternatives, all genuinely available. **Big-bang refactor** — rejected: nothing
would be able to say whether Factory V2 still behaves as it did, and this
codebase has already been bitten by a station that reported itself walked while
verifying nothing. **Refactor first, extract a DSL from the result** — rejected
as the same trap in a different order; it produces a language shaped by one
implementation's accidents. **Adopt an existing standard instead of building**
(BPMN/CMMN/DMN, Flowable, Cedar) — not rejected on the merits but deferred with a
detector: the survey found no mature system owning this abstraction, and the
conditions under which that judgement should be revisited are armed as
[Nordize/karant#67](https://github.com/Nordize/karant/issues/67).

Consequences. A DSL that **cannot** express one of the ten lines is the method
working, not failing — the design flaw surfaces while it is still cheap, and that
outcome must be reported rather than worked around by widening the language until
it fits. The literal and the derived value coexist until parity holds, which is
duplication accepted on purpose and removed at the flip. The finish line says
nothing about whether the DSL is *pleasant*, only whether it is *faithful*;
expressiveness is judged separately and later, by writing a line that does not
exist yet. And this decision covers `v2-model.ts` only: whether station
sequencing or `engine.ts`'s gate dispatch ever become DSL-driven is a further
decision, deliberately not taken here, because the first proof does not need it.
