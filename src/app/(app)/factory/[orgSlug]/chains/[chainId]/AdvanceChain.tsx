"use client";

/**
 * The control that moves a chain forward.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS DID NOT EXIST, AND WHAT THAT COST
 * -----------------------------------------------------------------------------
 *
 * CHAINS.md §9 Phase 3 decided there is NO background driver, and gave the
 * reason: "every line's final segment is EMPTY, so a line boundary is always
 * crossed by a PERSON'S request". That decision is right and is unchanged here.
 *
 * What was never built is the affordance. `api/chains/walk` had NO CALLER
 * anywhere in `src/` until 2026-08-23 — no fetch, no button, and the chain
 * detail page was not even a client component. `startChain` set `status =
 * 'running'` and stopped. Measured on chain 630ca903: status `running`,
 * position 0, and ZERO runs. It reported a current line, said "not started",
 * and could not be moved by anybody.
 *
 * The Inngest outbox does not rescue it either: `0062`'s trigger fires on
 * `run_events`, and a chain with no runs has no events, so the drain has
 * nothing to drain. The first run has to be asked for.
 *
 * -----------------------------------------------------------------------------
 * ONE PRESS IS NOT ONE STATION
 * -----------------------------------------------------------------------------
 *
 * The route walks until the next DECISION POINT, because a stop is where a
 * person is owed a say and nowhere else is. The button says so, rather than
 * leaving somebody to find out by spending — §13.4's rule for the paid controls
 * on `/chains/new` applies just as much here.
 */

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT, type Translate } from "@/lib/i18n/provider";
import { decisionLabelKey } from "@/lib/factory/v2-model";

type WalkOutcome = { state: "refused"; message: string } | { state: string };

type WalkResponse = {
  error?: string;
  stoppedBecause?: string;
  decisions?: string[];
  askHeadline?: string;
  spendUsd?: number;
  budgetUsd?: number;
  outcomes?: WalkOutcome[];
};

/*
  EVERY ONE OF THESE IS A 200, NOT AN `error` -- the walk did exactly what it
  was asked and is SAYING why it did no more, which is not the same thing as
  failing. Reading only `body.error` let all six of these render as "nothing
  happened": the button went quiet, the page refreshed, and the stage looked
  unchanged whether the request had hit an open ask, an unrecorded decision,
  the chain's own budget, a refused station, or simply ran out of its own time
  budget mid-loop -- REPORTED as "clicked Run to the next stop, not going
  anywhere" on a chain that was four Execute passes into its five-pass ceiling
  with nothing actually wrong.

  `line_complete` is deliberately absent: that is a line boundary actually
  crossed, and the page already shows it -- a new line, a new ribbon, nothing
  silent about it.
*/
function stopNote(body: WalkResponse, t: Translate): string | null {
  const decisions = (body.decisions ?? []).map((d) => t(decisionLabelKey(d))).join(", ");
  switch (body.stoppedBecause) {
    case "ask_open":
      return t("chains.stopped.askOpen", { headline: body.askHeadline ?? "" });
    case "decision_not_recorded":
      return t("chains.stopped.decisionNotRecorded", { decisions });
    case "chain_budget_spent":
      return t("chains.stopped.chainBudgetSpent", {
        spend: (body.spendUsd ?? 0).toFixed(2), budget: (body.budgetUsd ?? 0).toFixed(2),
      });
    case "station_refused": {
      const refused = (body.outcomes ?? []).find(
        (o): o is { state: "refused"; message: string } => o.state === "refused",
      );
      return t("chains.stopped.stationRefused", { message: refused?.message ?? "" });
    }
    case "request_budget":
      return t("chains.stopped.requestBudget");
    case "decision":
      return t("chains.stopped.decision", { decisions });
    default:
      return null;
  }
}

export function AdvanceChain({ chainId, status }: { chainId: string; status: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** Not an error -- the server's own reason for stopping short. Kept apart
      from `message` so it never borrows that state's red, error-implying
      styling. */
  const [note, setNote] = useState<string | null>(null);
  /*
    THE SAME TWO SIGNALS `FactoryV2.tsx` USES, and nothing else was showing
    while a walk was in flight: the button said "Running..." and then just sat
    there, indistinguishable from stuck, for however long the request actually
    took — `api/chains/walk` can run for tens of seconds and once looped
    Execute five times.

    The sweep bar is switched off under `prefers-reduced-motion` (globals.css),
    and the elapsed count is why the component still shows something moving
    either way — one is not decoration for the other.
  */
  const [elapsed, setElapsed] = useState(0);
  const busy = working || pending;

  useEffect(() => {
    if (!busy) { setElapsed(0); return; }
    setElapsed(0);
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [busy]);

  /*
    EVERY HOOK MUST RUN BEFORE THIS LINE, ON EVERY RENDER.

    A chain that finishes moves `status` from "running" to "done" on the SAME
    mounted instance -- `router.refresh()` swaps this component's props, it
    does not remount it. This return used to sit ABOVE `useEffect`, so the
    render that carried the finishing status skipped a hook the render before
    it had called: "Rendered fewer hooks than expected", the moment a walk
    this button triggered actually finished the chain.

    The same three the route accepts. A `done`, `failed` or `abandoned` chain
    has nothing to advance, and rendering a dead button is worse than
    rendering none: it invites a press that can only produce an error.
  */
  if (!["running", "blocked", "planning"].includes(status)) return null;

  function advance() {
    setMessage(null);
    setNote(null);
    setWorking(true);
    startTransition(async () => {
      try {
        const response = await fetch("/api/chains/walk", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chainId }),
        });
        const body = (await response.json()) as WalkResponse;
        /*
          THE ERROR IS READ. A walk that refused returns a 4xx with a sentence,
          and swallowing it would leave the page looking merely slow while
          nothing had happened — which is exactly how the missing caller went
          unnoticed in the first place.
        */
        if (body?.error) { setMessage(body.error); return; }
        setNote(stopNote(body, t));
        router.refresh();
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setWorking(false);
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1.5 w-full max-w-xs">
      <button
        type="button"
        className="k-btn px-4 py-2 text-sm shrink-0"
        disabled={busy}
        onClick={advance}
      >
        {busy ? t("chains.advancing") : t("chains.advance")}
      </button>
      {/* §13.4 — a control that spends says so BEFORE it is pressed. */}
      <span className="k-chip k-chip-stale">{t("chains.advanceCosts")}</span>
      {busy && (
        <div className="w-full">
          <div className="k-working h-1 rounded" role="progressbar" aria-busy="true" />
          <p className="k-muted text-xs mt-1 text-right">
            {t("chains.advanceElapsed", { seconds: elapsed })}
          </p>
        </div>
      )}
      {message && (
        <p className="text-xs max-w-sm text-right" style={{ color: "var(--crit)" }}>
          {message}
        </p>
      )}
      {note && (
        <p className="text-xs max-w-sm text-right" role="status" style={{ color: "var(--stale)" }}>
          {note}
        </p>
      )}
    </div>
  );
}
