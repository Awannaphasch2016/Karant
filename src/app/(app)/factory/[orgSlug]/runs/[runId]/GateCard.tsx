"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { advanceGate, sendBack, goBack } from "../../actions";
import { buildAtGateFive } from "../../dispatch-actions";
import { GATES, gateLabelKey } from "@/lib/factory/config";

/**
 * The one card a person acts on.
 *
 * ---------------------------------------------------------------------------
 * A FAILED CHECK IS A FORK, NEVER A WALL
 * ---------------------------------------------------------------------------
 *
 * When Validate fails this offers two buttons — send it back to Prebuild, or
 * let it try again — instead of a dead end with a red message. A junior who
 * meets a red screen with no next action files a ticket; one who meets two
 * buttons learns the system. `run_gates` has no unique key on (run_id, stage)
 * specifically so gate 3 can be opened a second time.
 *
 * ---------------------------------------------------------------------------
 * NOTHING SPINS BETWEEN PRESSES
 * ---------------------------------------------------------------------------
 *
 * `pending` shows while the request is in flight, because that is a real thing
 * happening. There is no idle animation, no "agent working…", and no elapsed
 * counter — nothing advances until someone presses, and implying otherwise is
 * the same dishonesty as a green band over a dead daemon.
 */
export function GateCard({
  runId,
  stage,
  gateCount,
  verbose,
  canAdvance,
  factoryOpen,
  clearanceTooLow,
  hasFailures,
  atEnd,
  canBuildPackage,
  canBuild,
  openedGates,
}: {
  runId: string;
  stage: number;
  gateCount: number;
  verbose: boolean;
  canAdvance: boolean;
  factoryOpen: boolean;
  clearanceTooLow: boolean;
  hasFailures: boolean;
  atEnd: boolean;
  /** Finished, but with no archive — a run from before gate 7 packed one. */
  canBuildPackage: boolean;
  /** Whether stage 4 produced a `package.json`. Without one there is nothing
      `npm run build` could do, and the control is not offered. */
  canBuild: boolean;
  /** Gates already opened, so a person can only go back somewhere they have been. */
  openedGates: number[];
}) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const gate = GATES.find((g) => g.stage === stage);
  const key = gate?.key ?? "draft";
  const next = GATES.find((g) => g.stage === stage + 1);

  const act = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) { setError(r.message ?? ""); return; }
      router.refresh();
    });

  return (
    <div className="k-card p-4 sm:p-5">
      <div className="flex items-baseline gap-2 mb-1 flex-wrap">
        <span className="k-mono text-[11px] k-muted uppercase tracking-wider">
          {t("factory.gate.position", { stage: String(stage), total: String(gateCount) })}
        </span>
        <h2 className="text-base font-semibold">{t(gateLabelKey(stage))}</h2>
        {gate?.costs && (
          <span className="k-chip k-chip-stale">{t("factory.costsMoney")}</span>
        )}
      </div>

      {/* The guidance. `user_preferences.guidance` turns this off; it is the
          default because the reader this was designed for is on week one. */}
      {verbose && (
        <div className="flex flex-col gap-2 mb-4 mt-2">
          <p className="k-muted text-[13px] leading-relaxed">{t(`factory.help.${key}.purpose`)}</p>
          <p className="k-muted text-[13px] leading-relaxed">{t(`factory.help.${key}.you`)}</p>
        </div>
      )}

      {hasFailures && stage === 5 && (
        <div
          className="rounded px-3 py-2.5 mb-4"
          style={{ background: "var(--crit-bg)", borderLeft: "2px solid var(--crit)" }}
          role="alert"
        >
          <p className="text-[13px] leading-relaxed" style={{ color: "var(--crit)" }}>
            {t("factory.validateFailed")}
          </p>
        </div>
      )}

      <div
        className="rounded px-3 py-2.5 mb-4"
        style={{ background: "var(--stale-bg)" }}
      >
        <p className="text-[12px] leading-relaxed" style={{ color: "var(--stale)" }}>
          {t("factory.cannotRun")}
        </p>
      </div>

      {error && (
        <p
          className="text-sm px-3 py-2 rounded mb-3"
          role="alert"
          style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
        >
          {error}
        </p>
      )}

      <div className="flex items-center gap-2.5 flex-wrap pt-3" style={{ borderTop: "1px solid var(--line)" }}>
        {atEnd ? (
          <>
            <span className="k-chip k-chip-verify">{t("factory.finished")}</span>
            {/* Re-opening gate 7 repacks the folder. Append-only means the log
                records both presses, which is the truth of what happened. */}
            {canBuildPackage && (
              <button
                type="button"
                className="k-btn-ghost px-3 py-2 text-sm"
                disabled={pending || !canAdvance}
                onClick={() => act(() => advanceGate(runId, 7))}
              >
                {pending ? t("factory.working") : t("factory.buildPackage")}
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              className="k-btn px-3.5 py-2 text-sm"
              disabled={pending || !canAdvance}
              onClick={() => act(() => advanceGate(runId))}
            >
              {pending
                ? t("factory.working")
                : t("factory.continueTo", { gate: next ? t(gateLabelKey(next.stage)) : "" })}
            </button>

            {hasFailures && stage === 5 && (
              <button
                type="button"
                className="k-btn-ghost px-3 py-2 text-sm"
                disabled={pending || !canAdvance}
                onClick={() => act(() => sendBack(runId))}
              >
                {t("factory.fixTheInput")}
              </button>
            )}

            {/*
              THE ONE PLACE SOMETHING REALLY RUNS.

              Everywhere else in this product an idle indicator would be a lie —
              nothing advances until a person presses. This is the exception:
              `npm install`, `npm run lint` and `npm run build` genuinely
              execute while the button is disabled, which can take a minute on a
              cold install.

              It used to queue a job for a runner nobody ever registered, so its
              honest outcome was "awaiting a runner", for ever. The label still
              refuses the obvious shorthand: a zero exit is what those commands
              returned, not a statement that the artifact is correct.
            */}
            {stage === 5 && (
              canBuild ? (
                <button
                  type="button"
                  className="k-btn-ghost px-3 py-2 text-sm"
                  disabled={pending || !canAdvance}
                  onClick={() => act(() => buildAtGateFive(runId))}
                >
                  {pending ? t("factory.building") : t("factory.buildItHere")}
                </button>
              ) : (
                <span className="k-muted text-xs leading-relaxed">
                  {t("factory.nothingToBuild")}
                </span>
              )
            )}
          </>
        )}

        {/*
            GOING BACK. Only to a gate this run has already opened — offering
            gate 6 to a run that has never reached it would be offering to
            "return" somewhere nobody has been.

            What it destroys is stated on the control, not discovered
            afterwards: everything produced at or after that gate goes, because
            a document built from a brief you have since changed is not a
            document about anything. The gate log keeps both presses.
        */}
        {openedGates.filter((g) => g < stage).length > 0 && (
          <select
            aria-label={t("factory.goBack", { gate: "" }).trim()}
            title={t("factory.goBackWarns")}
            className="k-select text-xs px-2 py-1.5"
            disabled={pending || !canAdvance}
            value=""
            onChange={(e) => {
              const to = Number(e.target.value);
              if (!to) return;
              act(() => goBack(runId, to));
            }}
          >
            <option value="">{pending ? t("factory.goingBack") : t("factory.goBack", { gate: "…" })}</option>
            {openedGates.filter((g) => g < stage).map((g) => (
              <option key={g} value={g}>{t(gateLabelKey(g))}</option>
            ))}
          </select>
        )}

        <span className="k-muted text-[11px] ml-auto">
          {clearanceTooLow
            ? t("factory.clearanceTooLow")
            : !factoryOpen
              ? t("factory.band.closed")
              : t("factory.onlyYou")}
        </span>
      </div>
    </div>
  );
}
