"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/provider";
import { readBuild, type BuildState } from "./build-actions";

/**
 * The terminal — what a machine that is not Karant did with this repository.
 *
 * -----------------------------------------------------------------------------
 * EVERY WORD HERE NAMES SOMEBODY ELSE
 * -----------------------------------------------------------------------------
 *
 * RUNNER.md section 7 is the rule this component exists to obey. Karant did not
 * run anything and must never write a sentence that reads as though it had:
 *
 *     never          write instead
 *     "All tests pass"      "14 of 14 passed on runner `hq-01`, commit …, 2026-08-07"
 *     "It works"            "The suite passed. Nobody has used it."
 *
 * So the heading is the runner's label and the exit code, the body is the raw
 * output, and there is no summary sentence anywhere that turns an exit code
 * into a verdict about the software. A green exit means the commands the runner
 * ran returned zero. It does not mean the code is correct, and this panel is
 * careful never to imply otherwise.
 *
 * -----------------------------------------------------------------------------
 * QUEUED IS NOT PENDING, AND IT IS NOT A PASS
 * -----------------------------------------------------------------------------
 *
 * If nobody is running a daemon, the job sits `queued` for ever. That is the
 * honest state and the panel says it in as many words — section 8: absence of a
 * runner must read as absence of a runner. A spinner would read as "nearly
 * there" for something that is never going to happen.
 */
export function BuildPanel({ runId }: { runId: string }) {
  const t = useT();
  const [state, setState] = useState<BuildState | null>(null);
  const [log, setLog] = useState<string>("");
  const [open, setOpen] = useState(true);
  const bodyRef = useRef<HTMLPreElement | null>(null);

  /*
    Polled, not subscribed. Realtime would be the right answer eventually and is
    a bigger change than this panel: a job runs for a minute or two, and a
    three-second poll of one row is cheap enough that the extra machinery buys
    nothing today. The interval stops the moment the job reaches a terminal
    state, so a finished page is not polling for ever.
  */
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      const next = await readBuild(runId);
      if (cancelled) return;
      setState(next);
      if (next?.log !== undefined && next.log !== null) setLog(next.log);
      const finished = next && (next.state === "done" || next.state === "failed" || next.state === "abandoned");
      if (!finished) timer = setTimeout(tick, 3000);
    };

    void tick();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [runId]);

  /* Follow the tail while it is still being written, and stop the moment a
     person scrolls up — a terminal that yanks itself back to the bottom while
     somebody is reading an error is worse than one that does not follow. */
  const followRef = useRef(true);
  useEffect(() => {
    const el = bodyRef.current;
    if (el && followRef.current) el.scrollTop = el.scrollHeight;
  }, [log]);

  if (!state) return null;

  const tone =
    state.state === "done" ? "verify"
    : state.state === "failed" ? "crit"
    : "stale";

  return (
    <section className="k-card p-4" style={{ borderLeft: `3px solid var(--${tone})` }}>
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="text-sm font-bold">{t("factoryV2.build.heading")}</h3>
        <span className={`k-chip ${state.state === "done" ? "k-chip-verify" : state.state === "failed" ? "k-chip-crit" : "k-chip-quiet"}`}>
          {state.state}
        </span>
        {state.runnerLabel && (
          <span className="k-chip">{t("factoryV2.build.onRunner", { label: state.runnerLabel })}</span>
        )}
        {state.exitCode !== null && (
          <span className="k-chip k-tabular">{t("factoryV2.build.exit", { code: state.exitCode })}</span>
        )}
        {state.phase && <span className="k-chip k-chip-quiet">{state.phase}</span>}
        <button
          type="button"
          className="k-btn-ghost text-xs px-2.5 py-1 ml-auto"
          onClick={() => setOpen((o) => !o)}
        >
          {t(open ? "factoryV2.build.hide" : "factoryV2.build.show")}
        </button>
      </div>

      {/*
        The one sentence that matters, and it is about WHO. Karant executed
        nothing; a machine it cannot see reported this, and it cannot verify
        that the machine told the truth.
      */}
      <p className="k-muted text-[11px] mt-1.5 leading-relaxed">
        {state.state === "queued"
          ? t("factoryV2.build.queuedNote")
          : state.state === "claimed"
            ? t("factoryV2.build.claimedNote", { label: state.runnerLabel ?? "?" })
            : t("factoryV2.build.reportedNote", {
                label: state.runnerLabel ?? "?",
                when: state.endedAt
                  ? new Date(state.endedAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })
                  : "—",
              })}
      </p>

      {state.lastError && (
        <p className="text-xs mt-2 px-3 py-2 rounded leading-relaxed"
           style={{ background: "var(--crit-bg)", color: "var(--crit)" }}>
          {state.lastError}
        </p>
      )}

      {open && (
        <>
          {log ? (
            <pre
              ref={bodyRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
              }}
              className="k-mono text-[11.5px] leading-relaxed whitespace-pre-wrap p-3 rounded mt-2.5 overflow-auto"
              style={{
                background: "var(--terminal-bg, #0d1117)",
                color: "var(--terminal-fg, #d0d7de)",
                maxHeight: "24rem",
              }}
            >{log}</pre>
          ) : (
            <p className="k-muted text-xs mt-2.5">
              {t(state.logMissing ? "factoryV2.build.logMissing" : "factoryV2.build.noLogYet")}
            </p>
          )}
        </>
      )}
    </section>
  );
}
