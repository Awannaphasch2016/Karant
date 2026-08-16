"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/provider";
import { readBuild } from "@/app/(app)/build-actions";

/**
 * The terminal — what `npm run lint` and `npm run build` actually printed.
 *
 * Shared by the Factory and Factory V2. Both build the same way now, in
 * Karant's own process, and two panels drifting apart would be two answers to
 * "did it build".
 *
 * -----------------------------------------------------------------------------
 * IT SHOWS A LOG OR IT SHOWS A REASON. IT NEVER SHOWS NOTHING
 * -----------------------------------------------------------------------------
 *
 * The version this replaces rendered `queued` and a paragraph explaining that a
 * runner would have to claim the job, which nobody ever did — so every finished
 * run carried a panel about a thing that was never going to happen.
 *
 * Now there are exactly two things to say. Either a compiler ran and this is
 * its output, or one could not run here and this is why. On Vercel it is always
 * the second, and saying so is the whole point: an empty panel and "this
 * deployment has no filesystem" look identical unless one of them is written
 * down.
 *
 * -----------------------------------------------------------------------------
 * THE HEADING NEVER SAYS THE SOFTWARE IS CORRECT
 * -----------------------------------------------------------------------------
 *
 * `RUNNER.md` §7 survives the runner's deletion, because it was never about the
 * runner. A zero exit means the commands returned zero. It does not mean the
 * code does what was asked, and no wording here implies it.
 */
export function BuildPanel({ runId, live = false }: { runId: string; live?: boolean }) {
  const t = useT();
  const [state, setState] = useState<{ log: string | null; unavailable: string | null } | null>(null);
  const [open, setOpen] = useState(true);
  const bodyRef = useRef<HTMLPreElement | null>(null);
  const followRef = useRef(true);

  /*
    Polled only while the run is LIVE. A finished run's log cannot change, and
    a transcript that keeps asking for it every three seconds is a page that
    never goes quiet.
  */
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      const next = await readBuild(runId);
      if (cancelled) return;
      setState(next);
      if (live && !next?.log) timer = setTimeout(tick, 3000);
    };

    void tick();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [runId, live]);

  useEffect(() => {
    const el = bodyRef.current;
    if (el && followRef.current) el.scrollTop = el.scrollHeight;
  }, [state?.log]);

  if (!state) return null;

  /* Read off the log rather than passed in: this component is mounted on a
     transcript too, where nothing is holding the outcome in memory. */
  const failed = state.log ? /exited [1-9]|killed after|failed with exit/.test(state.log) : false;
  const tone = state.log ? (failed ? "crit" : "verify") : "stale";

  return (
    <section className="k-card p-4" style={{ borderLeft: `3px solid var(--${tone})` }}>
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="text-sm font-bold">{t("factoryV2.build.heading")}</h3>
        {state.log && (
          <span className={`k-chip ${failed ? "k-chip-crit" : "k-chip-verify"}`}>
            {t(failed ? "factoryV2.build.failed" : "factoryV2.build.passed")}
          </span>
        )}
        {state.log && (
          <button
            type="button"
            className="k-btn-ghost text-xs px-2.5 py-1 ml-auto"
            onClick={() => setOpen((o) => !o)}
          >
            {t(open ? "factoryV2.build.hide" : "factoryV2.build.show")}
          </button>
        )}
      </div>

      {state.unavailable ? (
        <p className="k-muted text-[11px] mt-1.5 leading-relaxed">{state.unavailable}</p>
      ) : (
        <p className="k-muted text-[11px] mt-1.5 leading-relaxed">
          {state.log ? t("factoryV2.build.ranNote") : t("factoryV2.build.waiting")}
        </p>
      )}

      {open && state.log && (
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
            maxHeight: "26rem",
          }}
        >{state.log}</pre>
      )}
    </section>
  );
}
