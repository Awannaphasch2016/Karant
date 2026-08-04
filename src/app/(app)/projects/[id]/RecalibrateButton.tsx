"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { InfoPopover } from "@/components/InfoPopover";
import { recalibrate } from "./recalibrate-action";
import { useT } from "@/lib/i18n/provider";

/**
 * Re-run the work that goes stale without failing.
 *
 * Reports what it DID, not what it attempted. The button this sits beside
 * reported success for work that never ran — five documents left with every
 * chunk unembedded and no error anywhere — so the result line here is always
 * counted after the write, and an error replaces the result rather than
 * appearing next to it.
 */
export function RecalibrateButton({ projectId }: { projectId: string }) {
  const t = useT();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button
        type="button"
        className="k-btn-ghost text-sm px-3 py-1.5"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setNote(null);
            const r = await recalibrate(projectId);
            setNote({ ok: r.ok, text: r.message });
            if (r.ok) router.refresh();
          })
        }
      >
        {pending ? t("recalibrate.busy") : t("recalibrate.label")}
      </button>

      <InfoPopover title={t("recalibrate.title")} ariaLabel={t("recalibrate.title")}>
        <p>{t("recalibrate.lede")}</p>
        <ul className="mt-1 list-disc pl-4 space-y-1">
          <li>
            <strong>{t("recalibrate.embedLead")}</strong> {t("recalibrate.embedRest")}
          </li>
          <li>
            <strong>{t("recalibrate.checksLead")}</strong> {t("recalibrate.checksRest")}
          </li>
        </ul>
        <p className="mt-2">{t("recalibrate.whenLead")}</p>
        <p className="mt-2">
          {t("recalibrate.notLead")} <strong>{t("recalibrate.notStrong")}</strong>{" "}
          {t("recalibrate.notRest")}
        </p>
      </InfoPopover>

      {note && (
        <span
          className="text-xs"
          style={note.ok ? undefined : { color: "var(--crit)" }}
        >
          {note.text}
        </span>
      )}
    </div>
  );
}
