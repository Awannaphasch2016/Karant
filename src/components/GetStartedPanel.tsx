"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/provider";

/**
 * "Get started with Karant" — the onboarding checklist that rides at the top of
 * every signed-in page, and the guided run that drives a person through it.
 *
 * -----------------------------------------------------------------------------
 * WHY A PANEL AND NOT ANOTHER PAGE
 * -----------------------------------------------------------------------------
 *
 * `/chains/guide` already describes the thirteen steps. A person reading a page
 * about a form is not using the form; they read it once, navigate away, and
 * lose their place. The work spans FOUR surfaces — projects, the chain form,
 * the chain itself, the handover — so the only thing that can hold a place
 * across it is something that survives navigation. Hence a panel in the layout
 * rather than a thing on one route.
 *
 * -----------------------------------------------------------------------------
 * WHY PROGRESS LIVES IN localStorage AND NOT IN POSTGRES
 * -----------------------------------------------------------------------------
 *
 * A tick here means "I, at this browser, have done this once". It is not a fact
 * about the organisation and nobody else may act on it, so it earns no table,
 * no RLS policy and no write path. Storing it server-side would also make a
 * scratch mark outlive its own truth — the checklist is about learning the
 * product, and a person who already knows it should not have their history
 * carried between machines. The cost, stated: clearing site data restarts it,
 * and a second browser starts fresh. Both are acceptable for a tutorial.
 *
 * -----------------------------------------------------------------------------
 * WHAT "FORCE THE USER TO FOLLOW" MEANS HERE, AND WHAT IT DELIBERATELY DOES NOT
 * -----------------------------------------------------------------------------
 *
 * In guided mode the panel shows ONE step, large, with where to go and a single
 * way forward. That is as far as it goes. It does not disable the rest of the
 * interface, block navigation, or trap the reader in a modal. A tutorial that
 * seizes the product cannot be abandoned by somebody who turns out to need
 * something else first — and the person who most needs to leave is the one in
 * the middle of real work. `Exit` is always visible, and the panel is
 * dismissible for good.
 */

/** Thirteen steps, and where each one happens. Keys live in `chainGuide.*`. */
const STEPS: { key: string; href: string | null }[] = [
  { key: "s1", href: "/projects" },
  { key: "s2", href: "/chains/new" },
  { key: "s3", href: null },
  { key: "s4", href: null },
  { key: "s5", href: null },
  { key: "s6", href: null },
  { key: "s7", href: null },
  { key: "s8", href: null },
  { key: "s9", href: null },
  { key: "s10", href: null },
  { key: "s11", href: "/chains" },
  { key: "s12", href: "/chains" },
  { key: "s13", href: "/chains" },
];

const LS_DONE = "karant-getstarted-done";
const LS_OPEN = "karant-getstarted-open";
const LS_TOUR = "karant-getstarted-tour";
const LS_OFF = "karant-getstarted-off";

const read = (k: string) => {
  try { return window.localStorage.getItem(k); } catch { return null; }
};
const write = (k: string, v: string) => {
  try { window.localStorage.setItem(k, v); } catch { /* private mode — the panel still works, it just forgets */ }
};

export function GetStartedPanel() {
  const t = useT();

  /*
    EVERYTHING STARTS "NOT READY" AND NOTHING RENDERS UNTIL THE FIRST EFFECT.
    localStorage does not exist on the server, so reading it during render would
    produce markup the client then contradicts. Rendering nothing until mounted
    costs one frame and avoids a hydration mismatch on every signed-in page.
  */
  const [ready, setReady] = useState(false);
  const [off, setOff] = useState(false);
  const [open, setOpen] = useState(true);
  const [done, setDone] = useState<string[]>([]);
  const [tour, setTour] = useState<number | null>(null);

  useEffect(() => {
    setOff(read(LS_OFF) === "1");
    setOpen(read(LS_OPEN) !== "0");
    try {
      const raw = read(LS_DONE);
      setDone(raw ? (JSON.parse(raw) as string[]) : []);
    } catch { setDone([]); }
    const tRaw = read(LS_TOUR);
    setTour(tRaw === null || tRaw === "" ? null : Number(tRaw));
    setReady(true);
  }, []);

  if (!ready || off) return null;

  const total = STEPS.length;
  const doneCount = done.length;

  const persistDone = (next: string[]) => { setDone(next); write(LS_DONE, JSON.stringify(next)); };
  const toggle = (key: string) =>
    persistDone(done.includes(key) ? done.filter((k) => k !== key) : [...done, key]);

  const setOpenPersist = (v: boolean) => { setOpen(v); write(LS_OPEN, v ? "1" : "0"); };
  const setTourPersist = (v: number | null) => {
    setTour(v);
    write(LS_TOUR, v === null ? "" : String(v));
  };
  const dismiss = () => { setOff(true); write(LS_OFF, "1"); };

  /* ------------------------------------------------------------- collapsed */
  if (!open) {
    return (
      <div className="border-b px-4 py-2 flex items-center gap-3 text-sm">
        <button type="button" className="k-btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpenPersist(true)}>
          {t("getStarted.show")}
        </button>
        <span className="k-muted text-xs">
          {t("getStarted.progress", { done: String(doneCount), total: String(total) })}
        </span>
      </div>
    );
  }

  /* ------------------------------------------------------- guided one-step */
  if (tour !== null) {
    const i = Math.max(0, Math.min(tour, total - 1));
    const step = STEPS[i];
    const last = i === total - 1;
    return (
      <div className="border-b px-4 py-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <p className="k-muted text-xs">
              {t("getStarted.stepOf", { n: String(i + 1), total: String(total) })}
            </p>
            <h2 className="text-sm font-semibold mt-0.5">{t(`chainGuide.${step.key}Title`)}</h2>
            <p className="k-muted text-sm mt-1 max-w-3xl">{t(`chainGuide.${step.key}Body`)}</p>
          </div>
          <button type="button" className="k-btn-ghost px-3 py-1.5 text-xs shrink-0"
            onClick={() => setTourPersist(null)}>
            {t("getStarted.exit")}
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2 flex-wrap">
          {step.href && (
            <Link href={step.href} className="k-btn-ghost px-3 py-1.5 text-xs">
              {t("getStarted.takeMeThere")}
            </Link>
          )}
          <button type="button" className="k-btn-ghost px-3 py-1.5 text-xs"
            disabled={i === 0} onClick={() => setTourPersist(i - 1)}>
            {t("getStarted.prev")}
          </button>
          <button
            type="button"
            className="k-btn px-3 py-1.5 text-xs"
            onClick={() => {
              if (!done.includes(step.key)) persistDone([...done, step.key]);
              /* The last step ENDS the tour rather than wrapping to the first —
                 a tutorial that loops has no finish, and a person cannot tell
                 whether they are done. */
              setTourPersist(last ? null : i + 1);
            }}
          >
            {last ? t("getStarted.finish") : t("getStarted.next")}
          </button>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------- checklist */
  return (
    <div className="border-b px-4 py-3">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold">{t("getStarted.title")}</h2>
          <p className="k-muted text-xs mt-0.5">{t("getStarted.lede")}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <span className="k-muted text-xs">
            {t("getStarted.progress", { done: String(doneCount), total: String(total) })}
          </span>
          <button type="button" className="k-btn px-3 py-1.5 text-xs"
            onClick={() => setTourPersist(doneCount > 0 && doneCount < total ? doneCount : 0)}>
            {doneCount > 0 && doneCount < total ? t("getStarted.resume") : t("getStarted.play")}
          </button>
          <button type="button" className="k-btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpenPersist(false)}>
            {t("getStarted.hide")}
          </button>
        </div>
      </div>

      <ol className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.key}>
            <label className="flex items-start gap-2 text-xs cursor-pointer py-0.5">
              <input
                type="checkbox"
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                checked={done.includes(s.key)}
                onChange={() => toggle(s.key)}
                aria-label={t(`chainGuide.${s.key}Title`)}
              />
              <span className={done.includes(s.key) ? "k-muted line-through" : ""}>
                {t(`chainGuide.${s.key}Title`)}
              </span>
            </label>
            {i === STEPS.length - 1 && null}
          </li>
        ))}
      </ol>

      <div className="mt-2 flex items-center gap-3 flex-wrap">
        <Link href="/chains/guide" className="k-muted text-xs underline">
          {t("getStarted.openGuide")}
        </Link>
        <button type="button" className="k-muted text-xs underline" onClick={dismiss}>
          {t("getStarted.dismiss")}
        </button>
      </div>
    </div>
  );
}
