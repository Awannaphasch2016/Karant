"use client";

/*
  The conversation: hydrated turns, then the LIVE tail.

  -----------------------------------------------------------------------------
  THE THREAD IS SERVER STATE. THIS COMPONENT ONLY PRESSES BUTTONS
  -----------------------------------------------------------------------------

  Every turn above the tail came from `buildThread` over persisted rows. This
  component never appends a turn itself: after each server action it calls
  `router.refresh()`, the page re-reads the rows, and whatever was actually
  written is what appears. A turn drawn from client state would be the run
  claiming something the database has not recorded — the exact failure
  `solver-live` had, where the transcript lived in the tab.

  The control flow is ported from `FactoryV2.tsx` and `LiveClient.tsx`, minus
  the timers: nothing advances on its own here. One press, one action, one
  refresh. The station that calls a model (`modelStations`) holds the run until
  it has produced; a decision point (`pendingDecision`) holds it until a person
  records one; an open ask holds it until somebody answers on /asks.

  No spinner. A pending action is a DISABLED button carrying the station's
  name — FACTORY.md §12: the band must not lie about motion.

  -----------------------------------------------------------------------------
  WHAT THE COMPOSER DOES, PRECISELY
  -----------------------------------------------------------------------------

  It is `correctStation`: the text REPLACES the current station's note,
  verbatim, and the run rewinds so later stations are rebuilt from it. That is
  a stronger act than "add a message", and the hint under the box says so. It
  is deliberately aimed at the CURRENT station only — correcting an earlier
  one would leave downstream notes in storage that a resume would read as
  done, and `FactoryV2` only gets away with that because it holds the
  invalidation in client state, which this page refuses to do.
*/

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/lib/i18n/provider";
import {
  advance,
  runStation,
  recordDecision,
  sendBack,
  correctStation,
  finishRun,
  packageRun,
} from "@/app/(app)/factory-v2/actions";
import {
  WORKFLOW_TYPES,
  FUNCTION_IDS,
  functionNumber,
  functionLabelKey,
  decisionLabelKey,
  modelStations,
} from "@/lib/factory/v2-model";
import { MAX_EXECUTE_ITERATIONS } from "@/lib/factory/v2-loop";
import type { Turn } from "@/lib/workflow/thread";
import { SurfaceView } from "@/components/workflow/SurfaceView";
import type { SurfaceSpec } from "@/components/workflow/surface-spec";

const EXECUTE = functionNumber("execute");
const VERIFY = functionNumber("verify");
const CONFIRM = functionNumber("confirm");

type Props = {
  projectId: string;
  runId: string;
  workflowId: string;
  brief: string;
  status: string;
  live: boolean;
  terminal: boolean;
  station: number | null;
  uses: number[];
  pendingDecision: { id: string; decisionPoint: string } | null;
  pendingAskOpen: boolean;
  openItems: string[];
  segmentNo: number;
  spend: number;
  modelId: string | null;
  turns: Turn[];
  /** artifactId → signed GET. Resolved by the page; the pure builder knows no URLs. */
  downloads: Record<string, string>;
  notes: Record<number, string>;
};

type Verify = { blocking: number; checked: boolean | undefined; text: string };

export function ConversationClient(p: Props) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastVerify, setLastVerify] = useState<Verify | null>(null);
  const [incidentResolved, setIncidentResolved] = useState<string | undefined>(undefined);
  const [sendBackOpen, setSendBackOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [draft, setDraft] = useState("");

  const workflow = WORKFLOW_TYPES.find((w) => w.id === p.workflowId) ?? null;
  const stationName = (n: number) => t(functionLabelKey(FUNCTION_IDS[n - 1] ?? String(n)));

  const current = p.station;
  const idx = current === null ? -1 : p.uses.indexOf(current);
  const next = idx >= 0 && idx + 1 < p.uses.length ? p.uses[idx + 1] : null;
  const needsModel = Boolean(workflow && current !== null && modelStations(workflow).includes(current));
  const hasNote = current !== null && p.notes[current] !== undefined;
  const isExecute = current === EXECUTE;
  /* Execute is held open across passes: finished when its open-item list is
     empty or the passes are spent. Every other station is finished once it
     has produced. Read off the row, not remembered. */
  const executeDone = hasNote && (p.openItems.length === 0 || p.segmentNo >= MAX_EXECUTE_ITERATIONS);
  const awaitingOutput = needsModel && (isExecute ? !executeDone : !hasNote);
  const canAct = p.live && !p.pendingAskOpen && busy === null;
  const hasExecute = p.uses.includes(EXECUTE);
  const pastExecute = current !== null && hasExecute && current >= EXECUTE;

  /* Every action ends the same way: the row is re-read. A result is never
     drawn from the return value. */
  const finish = (r: { ok: boolean; message?: string }, ok?: string) => {
    setBusy(null);
    if (!r.ok) setError(t("thread.tail.refused", { message: r.message ?? "" }));
    else { setError(null); if (ok) setNotice(ok); }
    router.refresh();
  };

  const prior = () =>
    Object.entries(p.notes)
      .map(([n, text]) => ({ station: Number(n), text }))
      .sort((a, b) => a.station - b.station);

  const doRunStation = async () => {
    if (current === null || !workflow) return;
    setBusy(t("thread.tail.running", { station: stationName(current) }));
    const r = await runStation({
      runId: p.runId, workflowId: workflow.id, station: current, brief: p.brief, modelId: p.modelId, prior: prior(),
    });
    if (r.ok && current === VERIFY && r.blocking !== undefined) {
      setLastVerify({ blocking: r.blocking, checked: r.checked, text: r.text });
      setIncidentResolved(undefined);
    }
    finish(r);
  };

  const doAdvance = async (to: number) => {
    setBusy(t("thread.tail.advancing", { station: stationName(to) }));
    finish(await advance(p.runId, to));
  };

  const doRecord = async (decisionId: string) => {
    if (current === null) return;
    setBusy(t("thread.decide.recording"));
    finish(await recordDecision(p.runId, decisionId, current), t("thread.tail.recorded"));
  };

  const doSendBack = async (text: string) => {
    if (current === null) return;
    setBusy(t("thread.sendBack.sending"));
    const r = await sendBack(p.runId, current, text);
    if (!r.ok) { finish(r); return; }
    /* The laps go back to Execute, as FactoryV2 does after a refusal. */
    finish(await advance(p.runId, EXECUTE));
    setSendBackOpen(false);
    setReason("");
  };

  const doFinish = async () => {
    setBusy(t("thread.tail.finishing"));
    const f = await finishRun(p.runId);
    if (!f.ok) { finish(f); return; }
    setBusy(t("thread.tail.packaging"));
    finish(await packageRun({ runId: p.runId, workflowId: p.workflowId, brief: p.brief }));
  };

  const doCorrect = async () => {
    if (current === null || !draft.trim()) return;
    setBusy(t("thread.composer.sending"));
    const r = await correctStation(p.runId, current, draft.trim());
    if (r.ok) setDraft("");
    finish(r);
  };

  // ------------------------------------------------------------------ tail

  let tail: React.ReactNode = null;
  if (p.terminal) {
    tail = <p className="text-xs px-3 py-2.5 rounded" style={{ background: "var(--stale-bg)", color: "var(--stale)", borderLeft: "2px solid var(--stale)" }}>{t("thread.completed")}</p>;
  } else if (!p.live) {
    tail = <p className="text-xs k-muted">{t("thread.notLive")}</p>;
  } else if (p.pendingAskOpen) {
    tail = <p className="text-xs px-3 py-2.5 rounded" style={{ background: "var(--stale-bg)", color: "var(--stale)", borderLeft: "2px solid var(--stale)" }}>{t("thread.tail.askBlocks")}</p>;
  } else if (current !== null) {
    const incident: SurfaceSpec | null =
      lastVerify && lastVerify.blocking > 0 && current === VERIFY
        ? {
            kind: "incident",
            finding: t("thread.incident.finding", { n: lastVerify.blocking }),
            detail: lastVerify.text.slice(0, 400),
            remediation: t("thread.incident.remediation"),
            actions: [
              { id: "apply", label: t("thread.incident.apply") },
              { id: "continue", label: t("thread.incident.ignore") },
            ],
          }
        : null;

    const decisionCard = p.pendingDecision && !awaitingOutput ? (
      current === CONFIRM ? (
        <SurfaceView
          decisionPoint={p.pendingDecision.decisionPoint}
          busy={busy !== null}
          spec={{
            kind: "acceptance",
            evidence: [
              lastVerify
                ? t("thread.acceptance.verify", {
                    n: lastVerify.blocking,
                    how: t(
                      lastVerify.checked === false
                        ? "thread.acceptance.verifyNotUnderstood"
                        : lastVerify.checked
                          ? "thread.acceptance.verifyRan"
                          : "thread.acceptance.verifyNone",
                    ),
                  })
                : p.notes[VERIFY] === undefined
                  ? t("thread.acceptance.verifyAbsent")
                  : null,
              t("thread.acceptance.spend", { usd: p.spend.toFixed(2) }),
              t("thread.acceptance.noTests"),
            ].filter((x): x is string => x !== null),
            banner: t("thread.acceptance.banner"),
            actions: [
              { id: "accept", label: t("thread.acceptance.accept") },
              { id: "changes", label: t("thread.acceptance.changes") },
            ],
          }}
          onResolve={(v) => {
            if (v === "accept") void doRecord(p.pendingDecision!.id);
            else setSendBackOpen(true);
          }}
        />
      ) : (
        <div className="k-card p-3 space-y-2" style={{ borderColor: "var(--verify)" }}>
          <div className="flex items-center justify-between gap-2">
            <span className="k-chip k-chip-quiet k-mono text-xs">{p.pendingDecision.decisionPoint}</span>
            <span className="k-chip k-chip-stale text-xs">{t("thread.decide.waiting")}</span>
          </div>
          <p className="text-sm font-medium">{t("thread.decide.title", { what: t(decisionLabelKey(p.pendingDecision.id)) })}</p>
          <p className="text-xs k-muted">{t("thread.decide.lede")}</p>
          <button type="button" className="k-btn text-sm" disabled={!canAct} onClick={() => void doRecord(p.pendingDecision!.id)}>
            {busy ?? t("thread.decide.record")}
          </button>
        </div>
      )
    ) : null;

    let primary: React.ReactNode;
    if (awaitingOutput) {
      const label = isExecute && hasNote
        ? t("thread.tail.executeAgain", { n: p.openItems.length })
        : t("thread.tail.run", { station: stationName(current) });
      primary = <button type="button" className="k-btn text-sm" disabled={!canAct} onClick={() => void doRunStation()}>{busy ?? label}</button>;
    } else if (p.pendingDecision) {
      primary = <p className="text-xs k-muted">{t("thread.tail.waitingOnDecision")}</p>;
    } else if (next !== null) {
      primary = <button type="button" className="k-btn text-sm" disabled={!canAct} onClick={() => void doAdvance(next)}>{busy ?? t("thread.tail.advance", { station: stationName(next) })}</button>;
    } else {
      primary = <button type="button" className="k-btn text-sm" disabled={!canAct} onClick={() => void doFinish()}>{busy ?? t("thread.tail.finish")}</button>;
    }

    tail = (
      <div className="space-y-3">
        {incident && (
          <SurfaceView
            decisionPoint={`${stationName(VERIFY)} · ${t("thread.surface.blocking")}`}
            spec={incident}
            resolution={incidentResolved}
            busy={busy !== null}
            onResolve={(v) => {
              setIncidentResolved(v);
              if (v === "apply" && lastVerify) void doSendBack(lastVerify.text.slice(0, 2000));
            }}
          />
        )}
        {decisionCard}
        <div className="flex items-center gap-3 flex-wrap">
          {primary}
          {pastExecute && !sendBackOpen && (
            <button type="button" className="k-btn-ghost text-xs" disabled={!canAct} onClick={() => setSendBackOpen(true)}>
              {t("thread.sendBack.open")}
            </button>
          )}
          {p.spend > 0 && <span className="k-muted text-[11px] k-tabular">{t("thread.tail.spend", { usd: p.spend.toFixed(4) })}</span>}
        </div>
        {sendBackOpen && (
          <div className="k-card p-3 space-y-2" style={{ borderLeft: "3px solid var(--crit)" }}>
            <label className="text-xs font-bold block" htmlFor="send-back-reason">{t("thread.sendBack.reason")}</label>
            <textarea
              id="send-back-reason"
              className="k-card w-full px-2 py-1.5 text-sm"
              rows={3}
              value={reason}
              placeholder={t("thread.sendBack.placeholder")}
              onChange={(e) => setReason(e.target.value)}
              disabled={busy !== null}
            />
            <div className="flex gap-2">
              <button type="button" className="k-btn text-sm" disabled={!canAct || !reason.trim()} onClick={() => void doSendBack(reason.trim())}>
                {busy ?? t("thread.sendBack.confirm")}
              </button>
              <button type="button" className="k-btn-ghost text-sm" disabled={busy !== null} onClick={() => { setSendBackOpen(false); setReason(""); }}>
                {t("thread.sendBack.cancel")}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-3xl flex flex-col gap-3">
      <ol className="space-y-2">
        {p.turns.map((turn, i) => (
          <li key={`${turn.kind}-${turn.at}-${i}`}>
            <TurnRow turn={turn} downloads={p.downloads} stationName={stationName} />
          </li>
        ))}
      </ol>

      {error && (
        <p className="text-xs px-3 py-2 rounded" style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}>{error}</p>
      )}
      {notice && !error && <p className="text-xs k-muted">{notice}</p>}

      {tail}

      {p.live && current !== null && (
        <form
          className="k-card p-2 mt-2"
          onSubmit={(ev) => { ev.preventDefault(); void doCorrect(); }}
        >
          <div className="flex gap-2 items-start">
            <textarea
              className="flex-1 px-2 py-1.5 text-sm bg-transparent outline-none"
              rows={2}
              value={draft}
              placeholder={t("thread.composer.placeholder")}
              onChange={(e) => setDraft(e.target.value)}
              disabled={busy !== null || p.pendingAskOpen}
            />
            {/* `shrink-0`: the textarea beside it is `flex-1`, so on a narrow
                screen the button was the thing that gave way — its label wrapped
                and then clipped. The text field is what should absorb the width. */}
            <button type="submit" className="k-btn text-sm shrink-0" disabled={!canAct || !draft.trim()}>
              {busy === t("thread.composer.sending") ? busy : t("thread.composer.send")}
            </button>
          </div>
          <p className="text-[11px] k-muted px-2 pb-1">
            {t("thread.composer.hint", { n: current, station: stationName(current) })}
          </p>
        </form>
      )}
    </div>
  );
}

// ------------------------------------------------------------------- turns

function TurnRow({
  turn,
  downloads,
  stationName,
}: {
  turn: Turn;
  downloads: Record<string, string>;
  stationName: (n: number) => string;
}) {
  const t = useT();
  /* A data value's label, or the value itself when this build has no word for
     it — `labelOrRaw` from the server dictionary, restated for the client. */
  const labelOrRaw = (key: string, raw: string) => { const hit = t(key); return hit === key ? raw : hit; };

  if (turn.kind === "user") {
    const caption =
      turn.source === "correction" && turn.station !== null
        ? t("thread.turn.correction", { n: turn.station, station: stationName(turn.station) })
        : turn.source === "send_back" && turn.station !== null
          ? t("thread.turn.sendBack", { n: turn.station, station: stationName(turn.station) })
          : turn.source === "answer"
            ? t("thread.turn.answer")
            : null;
    return (
      <div className="flex justify-end">
        <div className="k-card px-3 py-2 text-sm max-w-[85%]">
          <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-0.5">
            {t("thread.turn.you")}{caption ? ` · ${caption}` : ""}
          </div>
          <p className="whitespace-pre-line" lang={turn.source === "answer" ? "th" : undefined}>
            {turn.text ?? t("thread.turn.noText")}
          </p>
        </div>
      </div>
    );
  }

  if (turn.kind === "station") {
    const head = (
      <span className="text-xs">
        <span className="k-mono" style={{ color: "var(--muted)" }}>{turn.station}</span>{" "}
        <span className="font-bold">{stationName(turn.station)}</span>
        {turn.passes > 1 && <span className="k-chip k-chip-quiet ml-2">{t("thread.station.passes", { n: turn.passes })}</span>}
        {turn.corrected && <span className="k-chip k-chip-verify ml-2">{t("thread.station.corrected")}</span>}
        {" · "}
        <span className="k-muted">{turn.summary ?? t("thread.station.none")}</span>
      </span>
    );
    if (turn.text === null) return <p className="pl-1" style={{ borderLeft: "2px solid var(--line)" }}>{head}</p>;
    return (
      <details className="pl-1" style={{ borderLeft: `2px solid var(--${turn.corrected ? "verify" : "line"})` }}>
        <summary className="cursor-pointer">{head}</summary>
        <pre
          className="text-[12.5px] leading-relaxed whitespace-pre-wrap p-3 rounded overflow-x-auto mt-2"
          style={{ background: "var(--paper)", border: "1px solid var(--line)", maxHeight: "26rem" }}
        >{turn.text}</pre>
      </details>
    );
  }

  if (turn.kind === "decision") {
    return (
      <p className="text-xs pl-1" style={{ borderLeft: "2px solid var(--verify)" }}>
        <span style={{ color: "var(--verify)" }}>✓</span>{" "}
        {t("thread.decision.recorded", { what: t(decisionLabelKey(turn.decisionId)) })}{" "}
        <span className="k-mono k-muted">{turn.decisionPoint}</span>
      </p>
    );
  }

  if (turn.kind === "problem") {
    return (
      <div className="k-card p-3 space-y-2" style={{ borderLeft: `3px solid var(--${turn.state === "open" ? "crit" : "line"})` }}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-bold" style={{ color: turn.state === "open" ? "var(--crit)" : undefined }}>
            {t("thread.problem.title")} · {labelOrRaw(`asks.reason.${turn.reason}`, turn.reason)}
          </span>
          <span className={`k-chip text-xs ${turn.state === "open" ? "k-chip-crit" : "k-chip-quiet"}`}>
            {turn.state === "open" ? t("thread.problem.open") : turn.state === "answered" ? t("thread.problem.answered") : turn.state}
          </span>
        </div>
        <p className="text-sm" lang="th">{turn.headline}</p>
        {turn.options.length > 0 && (
          <ul className="space-y-1">
            {turn.options.map((o) => (
              <li key={o.id} className="k-card p-2 text-xs">
                <span className="font-medium" lang="th">{o.title}</span>
                {o.id === turn.recommendedOptionId && <span className="k-chip k-chip-verify ml-2">{t("thread.problem.recommended")}</span>}
                {o.detail && <p className="k-muted mt-0.5" lang="th">{o.detail}</p>}
                {(o.cost || o.risk) && <p className="k-muted k-mono mt-0.5">{[o.cost, o.risk].filter(Boolean).join(" · ")}</p>}
              </li>
            ))}
          </ul>
        )}
        {/* No browser action answers an ask — /asks/[id] is read-only by
            design (S6 cut the answering half first). Said here rather than
            implied by a missing button. */}
        {turn.state === "open" && <p className="text-[11px] k-muted">{t("thread.problem.readOnly")}</p>}
        <Link href={`/asks/${turn.askId}`} className="k-btn-ghost text-xs inline-block">{t("thread.problem.openLink")}</Link>
      </div>
    );
  }

  if (turn.kind === "result") {
    const url = downloads[turn.artifactId];
    return (
      <div className="k-card p-3 flex items-center justify-between gap-3 flex-wrap" style={turn.archive ? { borderLeft: "3px solid var(--verify)" } : undefined}>
        <span>
          <span className="k-mono text-[10px] tracking-wider uppercase k-muted block">
            {t(turn.archive ? "thread.result.archive" : "thread.result.file")}
          </span>
          <span className="k-mono text-xs break-all">{turn.filename}</span>{" "}
          <span className="k-muted text-[11px] k-tabular">{t("thread.result.kb", { kb: (turn.bytes / 1024).toFixed(1) })}</span>
        </span>
        {url && <a href={url} className={`${turn.archive ? "k-btn" : "k-btn-ghost"} text-xs px-2.5 py-1`}>{t("thread.result.download")}</a>}
      </div>
    );
  }

  // status
  const label =
    turn.type === "run.ended" ? t("thread.status.ended")
    : turn.type === "run.failed" ? t("thread.status.failed")
    : turn.type === "budget.warning" ? t("thread.status.budget")
    : t("thread.status.abandoned");
  return (
    <p className="text-xs pl-1">
      <span style={{ color: turn.crit ? "var(--crit)" : "var(--verify)" }}>●</span>{" "}
      <span className={turn.crit ? "" : "k-muted"} style={turn.crit ? { color: "var(--crit)" } : undefined}>
        {label}{turn.detail ? ` — ${turn.detail}` : ""}
      </span>
    </p>
  );
}
