/**
 * The stopping condition for a self-looping Execute.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A PURE FUNCTION IN ITS OWN FILE
 * -----------------------------------------------------------------------------
 *
 * Execute is the one station the model marks recursive, and a loop that cannot
 * tell progress from motion will spend a budget producing variations of the same
 * thing. So the part that decides whether to go round again is the part that
 * must not be wrong.
 *
 * Inside the server action it could only be exercised by paying a vendor, and a
 * test that costs money is a test nobody runs twice. Here it is decidable from
 * its arguments, so `npm run v2-loop-checks` can drive it through the paths a
 * real run almost never reaches — the stall, the ceiling, the invented id —
 * without a network call.
 *
 * That matters more than usual: the first live run closed everything on pass one
 * and never touched the stall path at all.
 *
 * -----------------------------------------------------------------------------
 * THE INVARIANT IS ENFORCED BY THE SHAPE
 * -----------------------------------------------------------------------------
 *
 * `0001` says of these columns: "Loop detector. The model may CLOSE an item but
 * may not edit or remove one."
 *
 * The list lives on the run. A turn may name ids to CLOSE and may add new text;
 * it is never handed the existing text to rewrite. So the rule holds because
 * there is no field through which to break it, rather than because something
 * remembers to check. An id that matches nothing closes nothing, and an item the
 * model simply forgot to mention survives — both failures are inert.
 */

export type OpenItem = { id: string; text: string };

/** Hard ceiling on passes, reached only if every one keeps closing something. */
/**
 * How many times Verify may send the run back to Execute.
 *
 * -----------------------------------------------------------------------------
 * WHY A SECOND BOUND, WHEN EXECUTE ALREADY HAS ONE
 * -----------------------------------------------------------------------------
 *
 * `MAX_EXECUTE_ITERATIONS` bounds how many times Execute runs in a row. It does
 * NOT bound how many times the run comes BACK to Execute after Verify has read
 * the stored files — that is a different cycle, through two more paid stations
 * each lap, and without its own ceiling a project the checker keeps objecting
 * to would go round until the budget stopped it.
 *
 * Two laps, because the first is the one that matters. Run 7450ad44's defect
 * was three lines; anything a model has failed to fix twice, with the exact
 * problem quoted at it both times, is not going to be fixed by asking a third
 * time — it is going to be fixed by a person, and the run should get out of
 * the way and say so.
 */
export const MAX_REWORK_LAPS = 2;

export const MAX_EXECUTE_ITERATIONS = 5;
/** Consecutive passes closing nothing before a person is asked instead. */
export const MAX_NO_PROGRESS = 2;

/** New work a single turn may add. A model that returns forty has lost the plot. */
const MAX_NEW_PER_TURN = 20;
const MAX_ITEM_CHARS = 300;

export type LoopTurn = {
  /** The list as it stands, before this turn. */
  openItems: readonly OpenItem[];
  /** Ids the model says it finished. Unknown ids are ignored, not an error. */
  closedIds: readonly string[];
  /** Work it discovered. Text only — it cannot address an existing item. */
  newOpen: readonly string[];
  /** 1-based. Pass one creates the list, so it cannot have closed anything. */
  iteration: number;
  /** Consecutive no-progress passes before this one. */
  noProgress: number;
};

export type LoopDecision = {
  nextOpen: OpenItem[];
  /** How many of `closedIds` actually matched something. */
  closed: number;
  madeProgress: boolean;
  noProgress: number;
  /** Nothing left to do. */
  finished: boolean;
  /** Went round without closing anything, twice. A person is asked. */
  stalled: boolean;
  /** Hit the ceiling while still making progress. */
  capped: boolean;
  /** Any of the three. The station releases and the run moves on. */
  done: boolean;
};

export function applyLoopTurn(turn: LoopTurn): LoopDecision {
  const closing = new Set(turn.closedIds);

  /* A set difference over IDS. An id the model invented matches nothing, so it
     cannot close work that is not done; an item it omitted survives. */
  const closed = turn.openItems.filter((o) => closing.has(o.id)).length;
  const remaining = turn.openItems.filter((o) => !closing.has(o.id));

  /*
    DE-DUPLICATED AGAINST WHAT IS ALREADY OPEN.

    A model that cannot close an item tends to re-report it every turn, so the
    list grows by one copy per pass while the work stays the same. Seen on a
    real run: the same sentence twice, the second carrying the first's id inside
    its own text. Without this the list is longest exactly when least is
    happening, which is the opposite of what a person reading it needs.

    Compared on trimmed text. An item worded differently is a different item —
    guessing at near-matches would silently drop real work.
  */
  const seen = new Set(remaining.map((o) => o.text));
  const added: OpenItem[] = turn.newOpen
    .filter((t) => typeof t === "string" && t.trim().length > 0)
    .map((t) => t.trim().slice(0, MAX_ITEM_CHARS))
    .filter((text) => {
      if (seen.has(text)) return false;
      seen.add(text);
      return true;
    })
    .slice(0, MAX_NEW_PER_TURN)
    .map((text, i) => ({ id: `i${turn.iteration}-${i + 1}`, text }));

  const nextOpen = [...remaining, ...added];

  /* Pass one is exempt: it is what CREATES the list, so having closed nothing
     is not standing still. Counting it would stall every run at pass three. */
  const madeProgress = turn.iteration === 1 || closed > 0;
  const noProgress = madeProgress ? 0 : turn.noProgress + 1;

  const finished = nextOpen.length === 0;
  const stalled = !finished && noProgress >= MAX_NO_PROGRESS;
  const capped = !finished && !stalled && turn.iteration >= MAX_EXECUTE_ITERATIONS;

  return {
    nextOpen,
    closed,
    madeProgress,
    noProgress,
    finished,
    stalled,
    capped,
    done: finished || stalled || capped,
  };
}
