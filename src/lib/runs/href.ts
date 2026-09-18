/**
 * Where a run actually lives — ONE rule, shared.
 *
 * Lifted verbatim out of /agents (issue #96) so the coordination pane and the
 * dashboard cannot drift apart on what a run's canonical URL is. Two shapes,
 * decided by two columns 0062 and 0069 put on the row: a CHAINED run belongs to
 * its line inside its chain, a V2 run to the eleven-station view.
 *
 * -----------------------------------------------------------------------------
 * THERE IS NO THIRD SHAPE ANY MORE, AND THIS FUNCTION KEPT EMITTING ONE
 * -----------------------------------------------------------------------------
 *
 * A Factory run used to go to the eight-gate page at
 * `/factory/<slug>/runs/<id>`. `2bfd2ac` deleted that page with the rest of
 * Factory V1 and this line was not revisited, so every non-chained run whose
 * `engine` is not `v2` has been handed a 404 from both surfaces that call this
 * — /agents and /pane. `runs.engine` still DEFAULTS to `'factory'` (0069), so
 * that is not a historical curiosity: it is what any insert that forgets the
 * column produces.
 *
 * `/agents/<id>` is where such a run goes instead. It is the one page that
 * renders a run of ANY engine — no engine test, no gate vocabulary, just the
 * row, its artifacts and its event log — which is also why it stays the
 * fallback for a row that arrives without its org slug. A link that cannot
 * resolve is worse than a plainer page that can.
 *
 * Pure: takes only what the row carries (plus the joined org slug), touches no
 * client, so a check can ask it directly.
 */

export type RunLocation = {
  id: string;
  chain_id?: string | null;
  engine?: string | null;
  /** PostgREST's many-to-one join shape: `orgs(slug)`. */
  orgs?: { slug: string } | null;
};

export function runHref(run: RunLocation): string {
  const slug = run.orgs?.slug;
  if (!slug) return `/agents/${run.id}`;
  if (run.chain_id) return `/factory/${slug}/chains/${run.chain_id}/${run.id}`;
  /* NOT `/factory/<slug>/runs/<id>` — see the header. That page is deleted, and
     `/factory/<slug>/v2/<id>` 404s anything whose engine is not `v2`. */
  return run.engine === "v2" ? `/factory/${slug}/v2/${run.id}` : `/agents/${run.id}`;
}
