"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n/provider";
import {
  FUNCTION_IDS,
  WORKFLOW_TYPES,
  functionNumber,
  functionLabelKey,
  functionDescKey,
  functionAskKey,
  workflowLabelKey,
  workflowDescKey,
  decisionLabelKey,
  type WorkflowType,
} from "@/lib/factory/v2-model";

/**
 * The Grand Unified Human Work Model, walkable.
 *
 * -----------------------------------------------------------------------------
 * WHAT THIS DEMONSTRATES, AND WHAT IT DELIBERATELY DOES NOT
 * -----------------------------------------------------------------------------
 *
 * One claim, made walkable: any workflow is a SUBSET of eleven cognitive
 * functions taken in SEQUENCE, and the places a person must decide are a
 * separate axis from the functions themselves.
 *
 * Nothing is executed and nothing is persisted. That is not a shortcut taken to
 * ship a demo — `runs.workflow_row` carries a CHECK from `0001` naming six
 * values, and four of the ten lines here are not among them. Writing a V2 run
 * would mean widening an 0001-era constraint on the way to something else, which
 * CLAUDE.md says to stop and raise. So the four extra lines can be SEEN before
 * anybody argues about the migration, and the page says on its face that it
 * stored nothing.
 *
 * -----------------------------------------------------------------------------
 * THE GATE IS THE POINT
 * -----------------------------------------------------------------------------
 *
 * A step carrying a decision point cannot advance until the decision is
 * recorded. That is the whole difference between this and a generic automation
 * graph, where a human-approval step is a node somebody can delete. Here the
 * Continue button is not merely discouraged — it does not act.
 *
 * The placement of each decision point is a PROPOSAL and the panel says so. The
 * source model names which decisions need a person and never which function they
 * belong to, and it cannot be inferred: Bug Fixing carries three decision points
 * and has no DECIDE tick at all.
 */

/** A step in a walk: the function, and any decisions that gate it. */
/** How long a station is shown before the run moves on. Slow enough to read,
    fast enough that an eleven-station line is not a coffee break. */
const STEP_MS = 1100;

type Step = { fn: (typeof FUNCTION_IDS)[number]; n: number; decisions: string[] };

function stepsFor(w: WorkflowType): Step[] {
  return w.uses.map((n) => {
    const fn = FUNCTION_IDS[n - 1];
    return { fn, n, decisions: w.decisions.filter((d) => d.at === fn).map((d) => d.id) };
  });
}

export function FactoryV2() {
  const t = useT();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [recorded, setRecorded] = useState<Record<string, boolean>>({});
  /*
    The brief rides along, and is never sent anywhere.

    Without it the walk is the model in the abstract — eleven definitions and a
    progress ribbon — which demonstrates the shape and nothing about anybody's
    work. With it, each step asks something OF a real request, which is the
    thing the model is for.

    Deliberately not part of `reset()`. Starting the same request again is the
    common case; retyping it is friction with no purpose.
  */
  const [brief, setBrief] = useState("");

  const [paused, setPaused] = useState(false);

  const workflow = WORKFLOW_TYPES.find((w) => w.id === selectedId) ?? null;
  const steps = useMemo(() => (workflow ? stepsFor(workflow) : []), [workflow]);

  /*
    ---------------------------------------------------------------------------
    IT RUNS ITSELF, AND STOPS ONLY WHERE A PERSON DECIDES
    ---------------------------------------------------------------------------

    The first version asked for a click at every station, which put a human in
    eleven places and so said nothing about which ones need one. A workflow that
    pauses everywhere is indistinguishable from a workflow that pauses nowhere:
    in both cases the stops carry no information.

    So the run advances on its own, and the ONLY thing that halts it is an
    unrecorded decision. Feature Development stops three times out of eleven —
    that ratio is the claim the model makes, and now the page demonstrates it
    rather than describing it.

    `blocking` is what gates the timer, so recording the last outstanding
    decision re-runs this effect and the run resumes with no second click. The
    cleanup matters more than it looks: React's development double-invoke would
    otherwise leave a stray timer and the run would skip a station.
  */
  const done = steps.length > 0 && step >= steps.length;
  const current = step < steps.length ? steps[step] : null;
  const blocking = current ? current.decisions.filter((d) => !recorded[d]) : [];
  const halted = blocking.length > 0;

  const barRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!workflow || done || paused || halted) return;
    const id = setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [workflow, step, paused, halted, done]);

  /* The bar is the only thing that says "still working" between stations —
     without it a slow step reads as a page that has stopped responding. */
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    el.style.transition = "none";
    el.style.width = "0%";
    const id = requestAnimationFrame(() => {
      el.style.transition = `width ${STEP_MS}ms linear`;
      el.style.width = "100%";
    });
    return () => cancelAnimationFrame(id);
  }, [step, paused, halted, done]);

  function choose(id: string) {
    setSelectedId(id);
    setStep(0);
    setRecorded({});
    setPaused(false);
  }

  function reset() {
    setStep(0);
    setRecorded({});
    setPaused(false);
  }

  // ---------------------------------------------------------------- chooser
  if (!workflow) {
    return (
      <div className="space-y-8">
        <section>
          <h2 className="text-sm font-bold mb-1">{t("factoryV2.functionsHeading")}</h2>
          <div className="k-card overflow-x-auto mt-2">
            <table className="w-full text-sm min-w-[34rem]">
              <tbody>
                {FUNCTION_IDS.map((id) => (
                  <tr key={id} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="px-4 py-2 k-mono text-xs w-10" style={{ color: "var(--verify)" }}>
                      {functionNumber(id)}
                    </td>
                    <td className="px-4 py-2 font-semibold text-xs whitespace-nowrap">
                      {t(functionLabelKey(id))}
                    </td>
                    <td className="px-4 py-2 k-muted text-xs">{t(functionDescKey(id))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="text-sm font-bold mb-1">{t("factoryV2.briefLabel")}</h2>
          <p className="k-muted text-sm mb-2 leading-relaxed max-w-3xl">{t("factoryV2.briefHint")}</p>
          <textarea
            className="k-select w-full px-3 py-2.5 text-sm max-w-3xl"
            rows={2}
            value={brief}
            placeholder={t("factoryV2.briefPlaceholder")}
            onChange={(e) => setBrief(e.target.value)}
          />
        </section>

        <section>
          <h2 className="text-sm font-bold mb-1">{t("factoryV2.chooseHeading")}</h2>
          <p className="k-muted text-sm mb-3">{t("factoryV2.chooseLede")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {WORKFLOW_TYPES.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => choose(w.id)}
                className="k-card p-4 text-left hover:opacity-90 transition-opacity"
                style={{ borderLeft: `3px solid var(--${w.inFactory ? "verify" : "stale"})` }}
              >
                <div className="flex items-baseline gap-2 flex-wrap mb-1">
                  <span className="font-bold text-sm">{t(workflowLabelKey(w.id))}</span>
                  <span className={`k-chip ${w.inFactory ? "k-chip-verify" : "k-chip-quiet"}`}>
                    {t(w.inFactory ? "factoryV2.inFactory" : "factoryV2.notInFactory")}
                  </span>
                </div>
                <p className="k-muted text-xs leading-relaxed mb-2.5">{t(workflowDescKey(w.id))}</p>
                <Ribbon uses={w.uses} />
                <div className="flex gap-2 flex-wrap mt-2.5">
                  <span className="k-chip">{t("factoryV2.usesCount", { n: w.uses.length })}</span>
                  <span className="k-chip k-chip-crit">
                    {t("factoryV2.decisionCount", { n: w.decisions.length })}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ---------------------------------------------------------------- the run
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" className="k-btn-ghost text-xs px-3 py-1.5" onClick={() => setSelectedId(null)}>
          {t("factoryV2.back")}
        </button>
        <button type="button" className="k-btn-ghost text-xs px-3 py-1.5" onClick={reset}>
          {t("factoryV2.restart")}
        </button>
        {!done && (
          <button
            type="button"
            className="k-btn-ghost text-xs px-3 py-1.5"
            disabled={halted}
            onClick={() => setPaused((p) => !p)}
          >
            {t(paused ? "factoryV2.resume" : "factoryV2.pause")}
          </button>
        )}
        <span className={`k-chip ${halted ? "k-chip-crit" : paused ? "k-chip-quiet" : "k-chip-verify"}`}>
          {t(halted ? "factoryV2.waiting" : paused ? "factoryV2.paused" : done ? "factoryV2.complete" : "factoryV2.running")}
        </span>
        {!workflow.inFactory && (
          <span className="k-chip k-chip-quiet">{t("factoryV2.notInFactory")}</span>
        )}
      </div>

      <section className="k-card p-4">
        <h2 className="text-lg font-bold">{t(workflowLabelKey(workflow.id))}</h2>
        <p className="k-muted text-sm mt-1 leading-relaxed">{t(workflowDescKey(workflow.id))}</p>
        {brief.trim() && (
          <div className="mt-3 p-3 rounded" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-1">
              {t("factoryV2.briefHeading")}
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-line">{brief.trim()}</p>
          </div>
        )}
        <div className="mt-3">
          <Ribbon uses={workflow.uses} at={done ? steps.length : step} large />
        </div>
        <p className="k-muted text-xs mt-2.5 leading-relaxed">
          {t("factoryV2.autoNote", { n: workflow.decisions.length, total: workflow.uses.length })}
        </p>
        {!workflow.inFactory && (
          <p className="text-xs mt-3 px-3 py-2 rounded leading-relaxed"
             style={{ background: "var(--stale-bg)", color: "var(--stale)" }}>
            {t("factoryV2.notInFactoryNote")}
          </p>
        )}
      </section>

      {current ? (
        <section className="k-card p-5" style={{ borderLeft: "3px solid var(--verify)" }}>
          <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
            {t("factoryV2.stepOf", { i: step + 1, n: steps.length })}
          </div>
          <h3 className="text-xl font-bold mt-1">
            <span className="k-mono text-sm mr-2" style={{ color: "var(--muted)" }}>
              {current.n}
            </span>
            {t(functionLabelKey(current.fn))}
          </h3>
          <p className="k-muted text-sm mt-1.5 leading-relaxed">{t(functionDescKey(current.fn))}</p>

          {/*
            Guidance, never output. The page states it executes nothing, so a
            step that read like a produced answer would contradict the banner
            three inches above it — and that is the exact confusion a demo
            audience carries away.
          */}
          <div className="mt-3.5 p-3 rounded" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-1">
              {t("factoryV2.askHeading")}
            </div>
            <p className="text-sm leading-relaxed">{t(functionAskKey(current.fn))}</p>
          </div>

          {current.decisions.length > 0 && (
            <div className="mt-4 p-3.5 rounded" style={{ background: "var(--crit-bg)", borderLeft: "2px solid var(--crit)" }}>
              <h4 className="text-sm font-bold" style={{ color: "var(--crit)" }}>
                {t("factoryV2.gateHeading")}
              </h4>
              <p className="text-xs mt-1 mb-2.5 leading-relaxed" style={{ color: "var(--crit)" }}>
                {t("factoryV2.gateLede")}
              </p>
              <ul className="space-y-1.5">
                {current.decisions.map((d) => (
                  <li key={d} className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      className={recorded[d] ? "k-chip k-chip-verify" : "k-btn text-xs px-3 py-1.5"}
                      disabled={recorded[d]}
                      onClick={() => setRecorded((r) => ({ ...r, [d]: true }))}
                    >
                      {recorded[d] ? t("factoryV2.complete") : t("factoryV2.decide")}
                    </button>
                    <span className="text-sm">{t(decisionLabelKey(d))}</span>
                  </li>
                ))}
              </ul>
              <p className="k-muted text-[11px] mt-2.5 leading-relaxed">{t("factoryV2.gateProposed")}</p>
            </div>
          )}

          {/*
            No Continue button. Nothing here is waiting on a click — the run
            advances itself, and the only control a person has is the decision
            above, which is the whole point. A button that merely repeated what
            the timer was about to do would put a human back at every station.
          */}
          <div className="mt-4 h-[3px] rounded overflow-hidden" style={{ background: "var(--line)" }}>
            <div
              ref={barRef}
              style={{ height: "100%", width: "0%", background: halted ? "var(--crit)" : "var(--verify)" }}
            />
          </div>
        </section>
      ) : (
        <section className="k-card p-5" style={{ borderLeft: "3px solid var(--ok, var(--verify))" }}>
          <h3 className="text-lg font-bold">{t("factoryV2.done")}</h3>
          <p className="k-muted text-sm mt-1.5 leading-relaxed">
            {t("factoryV2.doneLede", { n: steps.length, d: workflow.decisions.length })}
          </p>
          <div className="mt-3">
            <div className="k-mono text-[11px] tracking-wider uppercase k-muted mb-1.5">
              {t("factoryV2.decisionsMade")}
            </div>
            <ul className="space-y-1">
              {workflow.decisions.map((d) => (
                <li key={d.id} className="text-sm flex items-center gap-2">
                  <span className="k-chip k-chip-verify">{functionNumber(d.at)}</span>
                  {t(decisionLabelKey(d.id))}
                </li>
              ))}
            </ul>
          </div>
          <button type="button" className="k-btn px-4 py-2 text-sm mt-4" onClick={reset}>
            {t("factoryV2.restart")}
          </button>
        </section>
      )}
    </div>
  );
}

/**
 * Eleven dots — the whole model at a glance.
 *
 * A function this workflow does not use stays hollow rather than being removed,
 * because the SHAPE is the information: what makes Code Review different from
 * Feature Development is which dots are missing, and a compacted row of six
 * would look like a shorter workflow rather than a narrower one.
 */
function Ribbon({ uses, at, large = false }: { uses: number[]; at?: number; large?: boolean }) {
  const size = large ? "1.55rem" : "1.05rem";
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {FUNCTION_IDS.map((id, i) => {
        const n = i + 1;
        const used = uses.includes(n);
        const pos = uses.indexOf(n);
        const passed = used && at !== undefined && pos < at;
        const isNow = used && at !== undefined && pos === at;
        return (
          <span
            key={id}
            className="inline-flex items-center justify-center k-mono"
            style={{
              width: size,
              height: size,
              fontSize: large ? "0.7rem" : "0.55rem",
              borderRadius: "50%",
              border: `1px solid ${used ? "var(--verify)" : "var(--line)"}`,
              background: passed || isNow ? "var(--verify)" : "transparent",
              color: passed || isNow ? "var(--paper)" : used ? "var(--verify)" : "var(--muted)",
              opacity: used ? 1 : 0.4,
              outline: isNow ? "2px solid var(--verify)" : undefined,
              outlineOffset: "1px",
            }}
          >
            {n}
          </span>
        );
      })}
    </div>
  );
}
