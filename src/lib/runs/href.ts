/**
 * Where a run actually lives — ONE rule, shared.
 *
 * Lifted verbatim out of /agents (issue #96) so the coordination pane and the
 * dashboard cannot drift apart on what a run's canonical URL is. Three shapes,
 * decided by two columns 0062 and 0069 put on the row: a CHAINED run belongs to
 * its line inside its chain, a V2 run to the eleven-station view, a Factory run
 * to the eight-gate one. The legacy flat URL is the fallback rather than an
 * error — that page redirects by engine, so a row that somehow arrives without
 * its slug still lands somewhere true.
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
  return run.engine === "v2"
    ? `/factory/${slug}/v2/${run.id}`
    : `/factory/${slug}/runs/${run.id}`;
}
