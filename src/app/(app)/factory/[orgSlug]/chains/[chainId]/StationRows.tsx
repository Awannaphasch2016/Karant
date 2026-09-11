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

import { Fragment, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { functionLabelKey } from "@/lib/factory/v2-model";
import { recordDecision, sendBack, correctStation, stationNoteUrl } from "@/app/(app)/factory-v2/actions";

export type StationView = {
  station: number;
  id: string;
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

export function StationRows({
  runId, stations, actionable,
}: {
  runId: string | null;
  stations: StationView[];
  /** False for a finished line: its decisions are history, not a question. */
  actionable: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** Which station has its send-back or correct panel showing. */
  const [panel, setPanel] = useState<{ station: number; kind: "back" | "edit" } | null>(null);
  const [text, setText] = useState("");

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
  */
  function noteFailure(status: number): string {
    if (status === 403) return t("chains.noteExpired");
    if (status === 404) return t("chains.noteMissing");
    return t("chains.noteFailed", { status: String(status) });
  }

  async function toggle(s: StationView) {
    if (open === s.station) { setOpen(null); return; }
    setOpen(s.station);
    /*
      FETCHED ONCE, ON OPENING. Eleven notes per line across three lines is
      thirty-three round trips a person mostly does not want; and a note that
      failed to load must say so rather than render as an empty station.
    */
    if (s.noteUrl && notes[s.station] === undefined) {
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
        const body = res.ok ? await res.text() : noteFailure(res.status);
        setNotes((c) => ({ ...c, [s.station]: body }));
      } catch {
        /* fetch() itself rejected: offline, DNS, or the request never left.
           A status-based message here would name a status nobody received. */
        setNotes((c) => ({ ...c, [s.station]: t("chains.noteOffline") }));
      }
    }
  }

  function run(fn: () => Promise<{ ok: boolean; message?: string }>) {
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
        router.refresh();
      } catch (err) {
        setMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    });
  }

  const working = busy || pending;

  return (
    <>
      <table className="w-full text-xs">
        <thead>
          <tr className="k-muted text-left">
            <th className="font-normal pb-1.5 w-8"></th>
            <th className="font-normal pb-1.5">{t("chains.col.station")}</th>
            <th className="font-normal pb-1.5">{t("chains.col.model")}</th>
            <th className="font-normal pb-1.5 text-right">{t("chains.col.cost")}</th>
            <th className="font-normal pb-1.5 text-right">{t("chains.col.tokens")}</th>
            <th className="font-normal pb-1.5 text-right">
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
                  <td className="py-1.5 k-mono k-muted">{s.model ?? dash}</td>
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
                        <pre className="k-mono text-xs whitespace-pre-wrap k-card p-3 max-h-96 overflow-auto">
                          {notes[s.station] ?? t("chains.noteLoading")}
                        </pre>
                      ) : (
                        <p className="k-muted text-xs">{t("chains.noNote")}</p>
                      )}

                      {actionable && s.ran && s.decisions.length > 0 && (
                        <div className="mt-3">
                          {s.decisions.map((d) => (
                            <div key={d} className="flex items-center gap-2 flex-wrap mb-2">
                              <span className="k-mono text-xs">{d}</span>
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
                            <button
                              type="button"
                              className="k-btn-ghost text-xs px-3 py-1.5"
                              disabled={working}
                              onClick={() => { setPanel({ station: s.station, kind: "back" }); setText(""); }}
                            >
                              {t("chains.sendBack")}
                            </button>
                            {/* The costs differ and the buttons must say so. */}
                            <span className="k-muted text-xs">{t("chains.gateHint")}</span>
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
                              <div className="flex items-center gap-2 flex-wrap mt-1.5">
                                <button
                                  type="button"
                                  className="k-btn text-xs px-3 py-1.5"
                                  disabled={working || !text.trim()}
                                  onClick={() => run(() =>
                                    panel.kind === "back"
                                      ? sendBack(runId as string, s.station, text)
                                      : correctStation(runId as string, s.station, text))}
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

      {message && (
        <p className="text-xs mt-2" style={{ color: "var(--crit)" }}>{message}</p>
      )}
    </>
  );
}
