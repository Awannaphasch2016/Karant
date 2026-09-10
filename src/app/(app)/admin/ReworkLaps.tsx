"use client";

/**
 * The rework ceiling, with its reason attached to it.
 *
 * prompt/CHAINS.md §6.4, conditions 2 and 3 — and they are the whole design of
 * this component, not decoration around a number input:
 *
 *   2. THE REASON FOR 2 MOVES ONTO THE PAGE. "A setting whose rationale is
 *      invisible gets changed by somebody who never read it." `v2-loop.ts`
 *      carries the argument; a person choosing 5 will never open that file.
 *   3. THE PAGE STATES THE COST CONSEQUENCE IN THE SAME PLACE. Laps + 1 is the
 *      paid-station count. Raising it raises spend linearly.
 *
 * So the rationale is NOT behind a tooltip, a "learn more", or a disclosure
 * triangle. It is above the control, in full, every time. A caveat somebody has
 * to open is a caveat that gets skipped by exactly the person in a hurry to
 * change the number.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT DOES NOT DO
 * -----------------------------------------------------------------------------
 *
 * It does not clamp. `set_rework_laps` REFUSES a value above the ceiling and
 * this renders the refusal — because a person typed it, and silently storing 5
 * when somebody asked for 50 reports success for a number they did not choose.
 * The select only offers legal values; the refusal exists for everything that
 * does not come through this select.
 */
import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/provider";
import { setReworkLaps } from "./rework-actions";

export function ReworkLaps({
  current,
  ceiling,
  canEdit,
}: {
  current: number;
  ceiling: number;
  /** Admin or owner. False renders the value and the reasoning, without a control. */
  canEdit: boolean;
}) {
  const t = useT();
  const [value, setValue] = useState(current);
  const [saved, setSaved] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const shown = saved ?? current;

  function save(next: number) {
    setMessage(null);
    startTransition(async () => {
      const result = await setReworkLaps(next);
      if (!result.ok) {
        setMessage(result.message);
        /* Snap back to what is STORED. Leaving the rejected number in the box
           reads as "saved", which is the opposite of what happened. */
        setValue(saved ?? current);
        return;
      }
      setSaved(result.laps);
      setValue(result.laps);
    });
  }

  return (
    <section className="k-card p-4">
      <h2 className="text-sm font-semibold">{t("admin.rework.heading")}</h2>

      {/*
        THE REASON, IN FULL, ABOVE THE CONTROL — §6.4 condition 2.
        Quoted from v2-loop.ts rather than paraphrased: the argument is the
        product of somebody having thought about it, and a summary of an
        argument is not an argument.
      */}
      <p className="k-muted text-xs mt-2 max-w-2xl leading-relaxed">
        {t("admin.rework.why")}
      </p>

      {/* THE COST CONSEQUENCE, IN THE SAME PLACE — §6.4 condition 3. */}
      <p className="text-xs mt-2 max-w-2xl leading-relaxed" style={{ color: "var(--stale)" }}>
        {t("admin.rework.cost", { attempts: shown + 1 })}
      </p>

      <div className="flex items-center gap-3 flex-wrap mt-4">
        <label className="text-xs k-muted" htmlFor="rework-laps">
          {t("admin.rework.label")}
        </label>
        {canEdit ? (
          <select
            id="rework-laps"
            className="k-input"
            value={value}
            disabled={busy}
            onChange={(e) => {
              const next = Number(e.target.value);
              setValue(next);
              save(next);
            }}
          >
            {Array.from({ length: ceiling + 1 }, (_, n) => (
              <option key={n} value={n}>
                {/* ZERO IS NAMED, not left as a bare "0". It is a real choice —
                    Verify reports and a person reads it — and a reader seeing
                    "0" in a list of numbers would assume it meant "unset". */}
                {n === 0 ? t("admin.rework.none") : t("admin.rework.laps", { n })}
              </option>
            ))}
          </select>
        ) : (
          <span className="k-chip k-chip-quiet k-mono">
            {shown === 0 ? t("admin.rework.none") : t("admin.rework.laps", { n: shown })}
          </span>
        )}

        {busy && <span className="k-muted text-xs">{t("admin.rework.saving")}</span>}
        {!busy && saved !== null && !message && (
          <span className="text-xs" style={{ color: "var(--verify)" }}>
            {t("admin.rework.saved")}
          </span>
        )}
      </div>

      {/*
        WHO MAY CHANGE IT, stated rather than inferred from a missing control.
        A reader who cannot edit should learn why, not conclude the feature is
        broken — the same reason `local-build.ts` returns a REASON rather than a
        boolean when it refuses to build.
      */}
      {!canEdit && (
        <p className="k-muted text-xs mt-3">{t("admin.rework.readOnly")}</p>
      )}

      {/* The audit is not shown here, and that is worth one line: it exists, it
          cannot be written by a person, and it is where a change is answered
          for later. */}
      <p className="k-muted text-xs mt-3">{t("admin.rework.audited")}</p>

      {message && (
        <p className="text-xs mt-3" style={{ color: "var(--crit)" }}>{message}</p>
      )}
    </section>
  );
}
