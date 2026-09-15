"use client";

/**
 * One line's eleven stations — openable, and gated where a person is owed a say.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A CLIENT COMPONENT NOW
 * -----------------------------------------------------------------------------
 *
 * The chain page was read-only: it showed where a line had got to and offered no
 * way to act on it. Everything a person could do lived on `/factory-v2`, which
 * is the walker for a STANDALONE run — so a chained line could be watched and
 * not answered.
 *
 * -----------------------------------------------------------------------------
 * THE THREE CONTROLS ARE V2's, NOT A SECOND VOCABULARY
 * -----------------------------------------------------------------------------
 *
 *   decide      `recordDecision` — writes the `gate.opened` event
 *   correct     `correctStation` — rewrites what a station said. FREE: v2-loop
 *               excludes `corrected: true` from the lap count on purpose, so a
 *               person rewriting a station must never forfeit a paid lap
 *   send back   `sendBack` — a rework lap. REQUIRES a reason and is bounded by
 *               `orgs.rework_laps`
 *
 * `FactoryV2.tsx` already argued the shape: "the source model calls station 10
 * 'accept it, or send it back', and only accepting existed — a gate with one
 * button is not a gate." The same holds here, and reusing the same three actions
 * is what keeps a chained line and a standalone run from drifting apart.
 *
 * -----------------------------------------------------------------------------
 * AND THE WALK ENFORCES IT
 * -----------------------------------------------------------------------------
 *
 * `api/chains/walk` refuses to pass a stop whose `gate.opened` is missing, and
 * returns `stoppedBecause: "decision_not_recorded"` naming which. That half was
 * written in the same change as this one, deliberately: buttons that record a
 * decision nothing reads would be the rework ceiling all over again.
 */

import { Fragment, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT, type Translate } from "@/lib/i18n/provider";
import { functionLabelKey, decisionLabelKey } from "@/lib/factory/v2-model";
import { recordDecision, sendBack, correctStation, stationNoteUrl } from "@/app/(app)/factory-v2/actions";
import { AdvanceChain } from "./AdvanceChain";

export type StationView = {
  station: number;
  id: string;
  /** A PERSON replaced this station's text — `gate.reopened` + `corrected`. */
  corrected: boolean;
  inLine: boolean;
  callsModel: boolean;
  ran: boolean;
  /** Decision ids owed at this station, and which of them are recorded. */
  decisions: string[];
  recorded: string[];
  model: string | null;
  usd: number | null;
  units: number | null;
  gap: string | null;
  /** Presigned, computed on the server. Null when the station left no note. */
  noteUrl: string | null;
};

const dash = "—";

/*
  WHY THE NOTE DID NOT LOAD — REPORTED 2026-09-11 FROM THE CHAIN PAGE.

  This said "This station's note could not be read." for every failure, which
  is true and useless: it names no cause and offers no action, so a person
  meeting it can only conclude the note is gone. It usually is not.

  A note's URL is PRESIGNED WHEN THE PAGE RENDERS and lives fifteen minutes
  (PRESIGN_TTL_SECONDS in r2/sign.ts). Leave a chain page open longer than
  that — which is normal, since a chain is watched while it runs — then open a
  station, and R2 rejects the stale signature. The note is fine; the link
  aged. So 403 says exactly that and names the fix, which is a reload.

  404 is the genuinely different fact: the artifact row exists and points at an
  object that is not there. Conflating it with an expired link would send
  somebody to reload forever.

  PURE, and outside the component: it was a closure over `t`, which made it a
  dependency of the note fetcher and, through that, of the effect that opens the
  gate. A function whose only input is its arguments has no business in a
  dependency list.
*/
function noteFailure(status: number, t: Translate): string {
  if (status === 403) return t("chains.noteExpired");
  if (status === 404) return t("chains.noteMissing");
  return t("chains.noteFailed", { status: String(status) });
}

export function StationRows({
  runId, stations, actionable, executeStation, chainId, chainStatus,
}: {
  runId: string | null;
  stations: StationView[];
  /** False for a finished line: its decisions are history, not a question. */
  actionable: boolean;
  /** This line's Execute station, or null when it has none. */
  executeStation: number | null;
  /** The chain this line belongs to — the walk is a CHAIN-level action, and it
   *  is rendered here because this is where the person deciding is looking. */
  chainId: string;
  chainStatus: string;
}) {
  const t = useT();
  const router = useRouter();
  /*
    WHICH KIND OF EDIT. Default FALSE — the free one.

    `correctStation` can now also rewind the run so everything after the
    corrected station is rebuilt, and the two are priced differently: the
    edit-only path is exempt from the lap count on purpose, the rebuilding one
    spends model calls and is bounded by `orgs.rework_laps`. Defaulting to the
    cheap one means a person who does not read the checkbox is not billed for a
    choice they did not make.
  */
  const [rebuild, setRebuild] = useState(false);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** Which station has its send-back or correct panel showing. */
  const [panel, setPanel] = useState<{ station: number; kind: "back" | "edit" } | null>(null);
  const [text, setText] = useState("");

  /*
    WHICH STATIONS HAVE BEEN ASKED FOR, so a note is fetched once.

    A ref and not `notes[station] === undefined`: the gate station is fetched by
    an EFFECT as well as by a click, and two callers reading a piece of state
    that the first has not finished writing is how the same note gets requested
    twice. The ref is written before the await, so the second caller sees it
    whatever React has done with the render queue.
  */
  const requested = useRef<Set<number>>(new Set());

  const loadNote = useCallback(async (s: StationView) => {
    /*
      FETCHED ONCE. Eleven notes per line across three lines is thirty-three
      round trips a person mostly does not want; and a note that failed to load
      must say so rather than render as an empty station.
    */
    if (!s.noteUrl || requested.current.has(s.station)) return;
    requested.current.add(s.station);
    {
      try {
        let res = await fetch(s.noteUrl);
        /*
          403 MEANS THE LINK AGED, NOT THAT THE NOTE IS GONE — so ask for a new
          one and try again, once. The URL on `s` was signed when this page
          rendered and lives fifteen minutes; a chain is watched for longer than
          that, so this is the ordinary case rather than an edge. Retrying ONCE
          and no more: a second 403 on a link minted a moment ago is a real
          refusal, and looping on it would hide that.
        */
        if (res.status === 403 && runId) {
          /* GUARDED, NOT CAST. `runId` is nullable on this component and the
             retry is simply unavailable without one — a cast would promise a
             value the type says may not be there. */
          const fresh = await stationNoteUrl(runId, s.station);
          if (fresh.ok) res = await fetch(fresh.url);
        }
        /* Awaited BEFORE the updater. `setNotes`'s callback is not async, and
           an `await` inside it is a syntax error rather than a slow read. */
        const body = res.ok ? await res.text() : noteFailure(res.status, t);
        setNotes((c) => ({ ...c, [s.station]: body }));
      } catch {
        /* fetch() itself rejected: offline, DNS, or the request never left.
           A status-based message here would name a status nobody received. */
        setNotes((c) => ({ ...c, [s.station]: t("chains.noteOffline") }));
      }
    }
    /* `useT()` returns a NEW function on every render, so this is re-made on
       every render whatever is listed here. It is a `useCallback` anyway
       because the effect below depends on it, and a plain function there reads
       as an update loop to anyone who has not found the ref that stops it. */
  }, [runId, t]);

  async function toggle(s: StationView) {
    if (open === s.station) { setOpen(null); return; }
    setOpen(s.station);
    void loadNote(s);
  }

  /**
   * The note as a file, signed FRESH at the moment of asking.
   *
   * Not a link on `s.noteUrl`: that signature was minted when the page
   * rendered and dies after fifteen minutes, and a chain is watched for longer
   * than that. An expired download does not fail politely — R2 answers with an
   * XML error document, which the browser saves as the `.md` the person asked
   * for. A file full of `<Error><Code>AccessDenied` named
   * `station-02-interpret.md` is worse than a refusal.
   */
  function download(s: StationView) {
    if (!runId) return;
    setMessage(null);
    startTransition(async () => {
      /*
        WRAPPED, like `run()` beside it. This was not, so a server action that
        REJECTED — rather than returning `{ ok: false }` — produced an unhandled
        rejection and absolutely nothing on screen. "I click Download and
        nothing happened" had a second possible cause behind the first one, and
        only one of them would ever have been reported.
      */
      try {
        const fresh = await stationNoteUrl(runId, s.station);
        if (!fresh.ok) { setMessage(fresh.message || t("chains.downloadFailed")); return; }
        /* `content-disposition: attachment` is signed into the URL by
           `downloadUrl`, so this saves the file and leaves the page where it is. */
        window.location.href = fresh.url;
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
      }
    });
  }

  /**
   * `clearNote` is the station whose note this action REPLACED.
   *
   * `toggle()` fetches a note once and keeps it in `notes`, which is CLIENT
   * state — so `router.refresh()` re-renders the server component and leaves
   * the cached text untouched. "Edit what it said" therefore saved correctly,
   * refreshed correctly, and showed the reader their PRE-EDIT text when they
   * reopened the station. Reported 2026-09-13; the write was never the bug.
   *
   * Dropping the key rather than writing the new text into it: the corrected
   * note is re-read from R2 through a freshly signed URL, so what appears is
   * what was STORED rather than what this component believed it sent.
   */
  function run(
    fn: () => Promise<{ ok: boolean; message?: string }>,
    clearNote?: number,
  ) {
    setMessage(null);
    setBusy(true);
    startTransition(async () => {
      try {
        const r = await fn();
        /* The error is READ. A refused write comes back as a result, not a
           throw, and swallowing it leaves the button looking merely slow. */
        if (!r.ok) { setMessage(r.message ?? t("chains.actionFailed")); return; }
        setPanel(null);
        setText("");
        if (clearNote !== undefined) {
          setNotes((c) => { const next = { ...c }; delete next[clearNote]; return next; });
          /* AND the fetch guard, or the note is never asked for again and the
             reader is shown their pre-edit text out of a cache that was
             emptied. The two are one cache in two halves. */
          requested.current.delete(clearNote);
          /* Reopened for them. They pressed save to see the result, and making
             them click the row again to find out whether it took is the same
             silence this fixes. */
          setOpen(clearNote);
        }
        router.refresh();
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    });
  }

  const working = busy || pending;

  /*
    =============================================================================
    THE GATE — WHERE THE CHAIN IS PARKED, AND THEREFORE WHERE THE CONTROLS GO
    =============================================================================

    The walk runs until a decision is owed and stops. That station is the ONLY
    place on this page where a person has something to do, and until 2026-09-14
    the button that resumes the walk sat at the foot of the page, past three
    other lines and a closing report — so the sequence was: read the station,
    scroll past everything, press a button, scroll back to see what changed.

    The frontier is the HIGHEST station that has run and owes a say. Highest and
    not first: Interpret's decision stays recorded for the rest of the line, so
    "the first station with decisions" would keep pointing at Interpret while the
    walk was parked at Confirm.

    `recorded` comes from the `gate.opened` events, which is the same row
    `api/chains/walk` reads before it will pass a stop — so this cannot offer to
    continue a walk the server would refuse, and cannot withhold one it would
    allow.
  */
  const gate = actionable
    ? [...stations].reverse().find((x) => x.inLine && x.ran && x.decisions.length > 0) ?? null
    : null;
  const gateStation = gate?.station ?? null;
  const gateOwes = gate ? gate.decisions.filter((d) => !gate.recorded.includes(d)) : [];

  /*
    THE GATE OPENS ITSELF, ONCE.

    A station a person is being asked to decide about is not a station they
    should have to find and click. `autoOpened` makes it once per gate: without
    it, closing the panel would be undone by the next render, and a control that
    reopens what you just closed is not a control.
  */
  const autoOpened = useRef<number | null>(null);
  useEffect(() => {
    if (gateStation === null || autoOpened.current === gateStation) return;
    autoOpened.current = gateStation;
    setOpen(gateStation);
    const target = stations.find((x) => x.station === gateStation);
    if (target) void loadNote(target);
    /* `stations` and `loadNote` are fresh identities on every render, so this
       runs on every render and does nothing on all but the first for a given
       gate. Listed anyway: an effect that calls `setOpen` with no dependency
       list is the shape of an update loop, and a reader — or eslint — has no
       way to tell it apart from one without reading the ref above. */
  }, [gateStation, stations, loadNote]);

  /*
    THE GATE BLOCK, DEFINED ONCE AND PLACED TWICE.

    It belongs inside the station that stopped the walk, which is where the
    reader is looking. But a panel can be COLLAPSED, and the first version of
    this put the only "Run to the next stop" on the page inside one — so closing
    a long note took the control away with it and left the chain unmovable with
    nothing on screen saying why.

    So it renders in the open panel when the gate is open, and under the table
    when it is not. One block, two positions, never both and never neither.
  */
  const gateBlock = gate === null ? null : (
    <div
      className="k-card p-3"
      style={{ borderLeft: `3px solid var(${gateOwes.length ? "--stale" : "--verify"})` }}
    >
      {gateOwes.length > 0 ? (
        <>
          <p className="text-xs k-muted mb-2">{t("chains.gate.owed")}</p>
          {/*
            THE ACCEPT BUTTON LIVES HERE TOO, AND THAT IS THE WHOLE POINT.

            Reported within the hour of the first version — "and the button is
            gone?". That version rendered this sentence and nothing else while a
            decision was outstanding, on the correct reasoning that "Run to the
            next stop" could then only be refused. The reasoning was right and
            the result was a block with no control in it: the one thing on the
            line that could be pressed was the Accept button further up, inside
            a panel, and a reader who had scrolled past it saw a page that had
            lost its button.

            An explanation is not an affordance. Whatever the state, this block
            now holds the control that state needs — Accept while a say is owed,
            Run once it is given — so the answer to "what do I press" is always
            in the same box.

            Named, not just "Accept": with two decisions owed at one station,
            two identical buttons is a guess.
          */}
          <div className="flex items-center gap-2 flex-wrap">
            {gateOwes.map((d) => (
              <button
                key={d}
                type="button"
                className="k-btn text-xs px-3 py-1.5"
                disabled={working || !runId}
                onClick={() => runId && run(() => recordDecision(runId, d, gate.station))}
              >
                {t("chains.decideNamed", { name: t(decisionLabelKey(d)) })}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="text-xs k-muted mb-2">{t("chains.gate.ready")}</p>
          <AdvanceChain chainId={chainId} status={chainStatus} />
        </>
      )}
    </div>
  );

  return (
    <>
      {/*
        THE FOUR NARROW COLUMNS ARE PINNED, so the slack goes to Station.

        The page went full width on 2026-09-14. A `w-full` table with six
        elastic columns spread that slack evenly, which on a wide monitor left a
        model name and its cost several hundred pixels apart with nothing
        between them — the reader has to track across emptiness to pair two
        facts that belong together. Station is the column that can USE the room:
        it holds the station name, the decision chips and the controls.
      */}
      <div className="k-scroll-x">
        <table className="w-full text-xs table-fixed">
          <thead>
            <tr className="k-muted text-left">
              <th className="font-normal pb-1.5 w-8"></th>
              <th className="font-normal pb-1.5">{t("chains.col.station")}</th>
              <th className="font-normal pb-1.5 w-48">{t("chains.col.model")}</th>
              <th className="font-normal pb-1.5 text-right w-24">{t("chains.col.cost")}</th>
              <th className="font-normal pb-1.5 text-right w-24">{t("chains.col.tokens")}</th>
              <th className="font-normal pb-1.5 text-right w-28">
                {t("chains.col.since")}
                <span className="block k-muted font-normal">{t("chains.col.sinceHint")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {stations.map((s) => {
              const outstanding = s.decisions.filter((d) => !s.recorded.includes(d));
              const isOpen = open === s.station;
              /* Openable only where there is something to read. A chevron on an
                 empty row is a promise the row cannot keep. */
              const canOpen = Boolean(s.noteUrl) || s.decisions.length > 0;

              return (
                /* KEYED ON THE FRAGMENT, not on the <tr>. The fragment is what
                   `map` returns, so a key on a child inside it is a key React
                   never sees — a row opening or closing could then reuse another
                   station's state. */
                <Fragment key={s.station}>
                  <tr
                    className="border-t"
                    style={{ borderColor: "var(--line, #e8e4dd)", opacity: s.inLine ? 1 : 0.45 }}
                  >
                    <td className="py-1.5 k-mono k-muted">{s.ran ? "✓" : ""}</td>
                    <td className="py-1.5">
                      {canOpen ? (
                        <button
                          type="button"
                          className="k-mono mr-1.5"
                          aria-expanded={isOpen}
                          aria-label={t(isOpen ? "chains.collapse" : "chains.expand")}
                          onClick={() => toggle(s)}
                        >
                          {isOpen ? "▾" : "▸"}
                        </button>
                      ) : (
                        <span className="k-mono mr-1.5 opacity-0">▸</span>
                      )}
                      <span className={s.ran ? "" : "k-muted"}>{t(functionLabelKey(s.id))}</span>
                      {/* A PERSON'S WORDS ARE NOT THE MODEL'S, and a reader
                          opening this station is entitled to know which they are
                          about to read. The conversation page has carried this
                          chip since the thread landed; this page had no signal at
                          all, so an edit saved and looked identical. */}
                      {s.corrected && (
                        <span className="k-chip k-chip-verify ml-2">{t("chains.corrected")}</span>
                      )}
                      {s.decisions.length > 0 && s.inLine && (
                        <span className="k-chip k-chip-stale ml-2">{t("chains.stopsHere")}</span>
                      )}
                      {/* SAID, not merely dimmed — a grey row otherwise reads as
                          skipped or failed rather than as not part of this line. */}
                      {!s.inLine && (
                        <span className="k-chip k-chip-quiet ml-2">{t("chains.station.notInLine")}</span>
                      )}
                      {s.inLine && !s.callsModel && (
                        <span className="k-chip k-chip-quiet ml-2">{t("chains.station.noCall")}</span>
                      )}
                      {/*
                        ONLY ON THE LINE A PERSON IS ACTUALLY AT.

                        Line 1's decisions were never recorded — it finished
                        before the walk required them — and a finished line was
                        still shouting "needs you" at somebody who can do nothing
                        about it. A demand nobody can satisfy trains people to
                        ignore the chip, which is the one thing it must not do.
                      */}
                      {actionable && s.ran && outstanding.length > 0 && (
                        <span className="k-chip k-chip-crit ml-2">{t("chains.awaitingYou")}</span>
                      )}
                    </td>
                    <td className="py-1.5 k-mono k-muted break-words">{s.model ?? dash}</td>
                    <td className="py-1.5 k-mono k-tabular text-right">
                      {s.usd === null ? <span className="k-muted">{dash}</span> : `$${s.usd.toFixed(4)}`}
                    </td>
                    <td className="py-1.5 k-mono k-tabular text-right k-muted">
                      {s.units === null ? dash : s.units.toLocaleString("en-GB")}
                    </td>
                    <td className="py-1.5 k-mono k-tabular text-right k-muted">{s.gap ?? dash}</td>
                  </tr>

                  {isOpen && (
                    <tr style={{ borderColor: "var(--line, #e8e4dd)" }}>
                      <td></td>
                      <td colSpan={5} className="pb-3">
                        {/* WHAT THE STATION SAID, verbatim. It is the thing a
                            person is being asked to decide about, so it is not
                            summarised and not translated. */}
                        {s.noteUrl ? (
                          <>
                            <pre className="k-mono text-xs whitespace-pre-wrap k-card p-3 max-h-96 overflow-auto">
                              {notes[s.station] ?? t("chains.noteLoading")}
                            </pre>
                            {/* The same bytes, as the `.md` the run actually
                                stored — `station-02-interpret.md`, the name the
                                archive uses for it too. */}
                            <button
                              type="button"
                              className="k-btn-ghost text-xs px-3 py-1.5 mt-2"
                              disabled={working}
                              onClick={() => download(s)}
                            >
                              {t("chains.downloadNote")}
                            </button>
                          </>
                        ) : (
                          <p className="k-muted text-xs">{t("chains.noNote")}</p>
                        )}

                        {actionable && s.ran && s.decisions.length > 0 && (
                          <div className="mt-3">
                            {s.decisions.map((d) => (
                              <div key={d} className="flex items-center gap-2 flex-wrap mb-2">
                                {/*
                                  THE LABEL, not the identifier. This rendered
                                  `requirements_scope` while the walk's own stop
                                  note three sections below rendered "Requirements
                                  & scope" — the same decision under two names, on
                                  one page. CLAUDE.md: a data value carries a
                                  `labelKey` beside it, and all 29 exist.
                                */}
                                <span className="text-xs font-medium">{t(decisionLabelKey(d))}</span>
                                {s.recorded.includes(d) ? (
                                  <span className="k-chip k-chip-ink">{t("chains.decided")}</span>
                                ) : (
                                  <button
                                    type="button"
                                    className="k-btn text-xs px-3 py-1.5"
                                    disabled={working}
                                    onClick={() => run(() => recordDecision(runId as string, d, s.station))}
                                  >
                                    {t("chains.decide")}
                                  </button>
                                )}
                              </div>
                            ))}

                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                className="k-btn-ghost text-xs px-3 py-1.5"
                                disabled={working}
                                onClick={() => {
                                  setPanel({ station: s.station, kind: "edit" });
                                  setText(notes[s.station] ?? "");
                                }}
                              >
                                {t("chains.correct")}
                              </button>
                              {/*
                                SEND BACK IS AN *EXECUTE* CONTROL, so it is only
                                offered from stations AFTER Execute.

                                It rewinds to just before Execute and re-runs from
                                there — everything earlier keeps what it produced.
                                Offered at Interpret that is close to nonsense: a
                                misread request means Decide and Plan were built on
                                it, and sending back to Execute would redo the work
                                while KEEPING the reasoning that was wrong. The
                                tool for an early station is "Edit what it said"
                                with the rebuild box ticked, which redoes
                                everything after the station you fixed.

                                Hidden rather than disabled — CLAUDE.md's own rule
                                for an unavailable option, because a greyed button
                                invites "how do I turn this on?" from somebody who
                                should not.

                                A line with NO Execute never shows it: "send it
                                back to Execute" cannot mean anything there.
                              */}
                              {executeStation !== null && s.station > executeStation && (
                                <button
                                  type="button"
                                  className="k-btn-ghost text-xs px-3 py-1.5"
                                  disabled={working}
                                  onClick={() => { setPanel({ station: s.station, kind: "back" }); setText(""); setRebuild(false); }}
                                >
                                  {t("chains.sendBack")}
                                </button>
                              )}
                              {/* The costs differ and the buttons must say so. */}
                              <span className="k-muted text-xs">
                                {t(executeStation !== null && s.station > executeStation
                                  ? "chains.gateHint"
                                  : "chains.gateHintEditOnly")}
                              </span>
                            </div>

                            {panel?.station === s.station && (
                              <div className="mt-2">
                                <textarea
                                  className="k-input w-full text-xs min-h-24"
                                  value={text}
                                  onChange={(e) => setText(e.target.value)}
                                  placeholder={t(panel.kind === "back"
                                    ? "chains.sendBackPlaceholder"
                                    : "chains.correctPlaceholder")}
                                  aria-label={t(panel.kind === "back"
                                    ? "chains.sendBackPlaceholder"
                                    : "chains.correctPlaceholder")}
                                />
                                {panel.kind === "edit" && (
                                  <label className="flex items-start gap-2 mt-1.5 text-xs cursor-pointer">
                                    <input
                                      type="checkbox"
                                      className="mt-0.5"
                                      checked={rebuild}
                                      onChange={(e) => setRebuild(e.target.checked)}
                                      disabled={working}
                                    />
                                    <span>
                                      <span className="font-medium">{t("chains.correctRebuild")}</span>
                                      {/* SAYS WHAT IT COSTS. The other path is free and
                                          this one is not; a checkbox that hides that is
                                          the placeholder-behind-a-copy-button mistake in
                                          a different shape. */}
                                      <span className="k-muted block">{t("chains.correctRebuildHint")}</span>
                                    </span>
                                  </label>
                                )}
                                <div className="flex items-center gap-2 flex-wrap mt-1.5">
                                  <button
                                    type="button"
                                    className="k-btn text-xs px-3 py-1.5"
                                    disabled={working || !text.trim()}
                                    onClick={() => run(
                                      () => panel.kind === "back"
                                        ? sendBack(runId as string, s.station, text)
                                        : correctStation(runId as string, s.station, text, rebuild),
                                      /* Only a correction replaces the note. A
                                         send-back adds an open item and leaves
                                         the station's own text alone. */
                                      panel.kind === "edit" ? s.station : undefined,
                                    )}
                                  >
                                    {t(panel.kind === "back" ? "chains.sendBackConfirm" : "chains.correctSave")}
                                  </button>
                                  <button
                                    type="button"
                                    className="k-btn-ghost text-xs px-3 py-1.5"
                                    disabled={working}
                                    onClick={() => { setPanel(null); setText(""); }}
                                  >
                                    {t("chains.cancel")}
                                  </button>
                                  <span className="k-muted text-xs">
                                    {t(panel.kind === "back" ? "chains.sendBackHint" : "chains.correctHint")}
                                  </span>
                                </div>
                              </div>
                            )}

                            {/*
                              THE CONTROL THAT RESUMES THE WALK, AT THE STATION
                              THAT STOPPED IT.

                              Before the decision is recorded there is no button,
                              because pressing it could only produce
                              `decision_not_recorded` — an action offered solely to
                              be refused. The sentence says what is owed instead,
                              and the Accept button owing it is three lines above.

                              After it is recorded the button appears in the same
                              place, so the reader's eye does not move between
                              deciding and continuing.
                            */}
                            {s.station === gateStation && <div className="mt-3">{gateBlock}</div>}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/*
        A LINE WITH NOTHING PARKED ON IT STILL HAS TO BE MOVABLE.

        `gate` is null when this line's run exists but no station has run yet —
        a queued run, or one whose first segment has not returned. There is no
        station to attach the control to, and hiding it would strand the reader
        on a line they cannot start. It sits under the table instead, which is
        still inside the line it belongs to rather than at the foot of the page.
      */}
      {actionable && gate === null && (
        <div className="mt-3">
          <AdvanceChain chainId={chainId} status={chainStatus} />
        </div>
      )}

      {/* And the gate's own block, whenever its station is closed. */}
      {gate !== null && open !== gateStation && <div className="mt-3">{gateBlock}</div>}

      {message && (
        <p className="text-xs mt-2" style={{ color: "var(--crit)" }}>{message}</p>
      )}
    </>
  );
}
