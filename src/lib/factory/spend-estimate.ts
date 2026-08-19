/**
 * What a station's model call could cost, BEFORE it is made.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A PURE FUNCTION IN ITS OWN FILE
 * -----------------------------------------------------------------------------
 *
 * Same reason as `v2-loop.ts`: inside the server action it could only be
 * exercised by paying a vendor, and a test that costs money is a test nobody
 * runs twice. Here it is decidable from its arguments, so a check can drive it
 * through the paths a real run rarely reaches — the missing price, the empty
 * prompt, the Execute ceiling — without a network call.
 *
 * -----------------------------------------------------------------------------
 * THE TWO TERMS DO NOT HAVE THE SAME CERTAINTY, AND THE COMMENT HAS TO SAY SO
 * -----------------------------------------------------------------------------
 *
 * `maxOutputTokens` is EXACT. It is the number handed to the provider as
 * `max_tokens`, so the call cannot emit more, and for Execute it is 16,000 —
 * where output is priced several times higher than input, it dominates the
 * total.
 *
 * `promptChars` is a CHARACTER COUNT, not a token count, and the divisor below
 * is a rough constant rather than a tokeniser. `CLAUDE.md` records why a
 * tokeniser would not settle it either: the same Thai sentence is 71 tokens on
 * `cl100k` and 31 on `o200k`, so any single number here is wrong for one of
 * them. It is called an estimate because it is one.
 *
 * -----------------------------------------------------------------------------
 * IT IS A CEILING, DELIBERATELY, AND THAT HAS A COST
 * -----------------------------------------------------------------------------
 *
 * `catalogue.ts` warns about exactly this: "An estimate that is wrong in the
 * expensive direction looks conservative and quietly stops the pipeline." Using
 * `maxOutputTokens` rather than a typical output length is wrong in that
 * direction on purpose, because the alternative is a made-up average — and what
 * a station actually emits has never been measured (`CHAINS.md` section 10, row
 * one). A ceiling is a fact; an average would be a number with no evidence
 * behind it, which is the worse of the two failures in this codebase.
 *
 * When that measurement exists, this can become a measured expected value with
 * the ceiling kept as the fallback. Until then the gate refuses slightly early,
 * and it says so rather than pretending to be precise.
 */

/**
 * Characters per token, assumed.
 *
 * Thai packs more characters per token than English on the tokenisers this
 * product's models use, so a single divisor is a compromise and not a
 * measurement. Lower would over-estimate the input term and refuse affordable
 * work; higher would under-estimate it. Input is the smaller term either way —
 * see the header.
 */
export const ASSUMED_CHARS_PER_TOKEN = 3;

export type ModelPricing = { inPerMTok: number; outPerMTok: number };

/**
 * Upper bound on one station call, in USD.
 *
 * Throws on a model with no published price rather than returning 0. A zero
 * estimate cannot be refused by any cap, which would be a gate that silently
 * never fires — `0020`'s own header calls that out about a cap written for a
 * misspelled kind, and it is the same failure through a different door.
 */
export function estimateStationUsd(
  promptChars: number,
  maxOutputTokens: number,
  pricing: ModelPricing | undefined,
): number {
  if (!pricing) {
    throw new Error(
      "Refusing to estimate a station's cost for a model with no published price. " +
        "A zero estimate passes every cap, which is a gate that never fires. " +
        "Add `pricing` to the model in src/lib/ai/catalogue.ts.",
    );
  }
  if (!Number.isFinite(promptChars) || promptChars < 0) {
    throw new Error(`Refusing to estimate from a prompt length of ${promptChars}.`);
  }
  if (!Number.isFinite(maxOutputTokens) || maxOutputTokens <= 0) {
    throw new Error(`Refusing to estimate with a max output of ${maxOutputTokens} tokens.`);
  }

  const inputTokens = Math.ceil(promptChars / ASSUMED_CHARS_PER_TOKEN);
  const inputUsd = (inputTokens / 1_000_000) * pricing.inPerMTok;
  const outputUsd = (maxOutputTokens / 1_000_000) * pricing.outPerMTok;
  return inputUsd + outputUsd;
}
