"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { FilePicker } from "@/components/FilePicker";
import { editBrief } from "../../actions";
import { attachToRun, detachFromRun } from "../../attach-actions";

/**
 * Change the brief, at Draft.
 *
 * ---------------------------------------------------------------------------
 * GOING BACK WITHOUT THIS WAS A DEAD END
 * ---------------------------------------------------------------------------
 *
 * `goBack` returned a run to gate 1 and the card then offered one button:
 * Continue. Reported 2026-08-07 — "when user click to go back to the previous
 * state like Draft, user cannot fix or edit anything." Going back existed,
 * editing did not, so the only thing you could do with a returned run was send
 * it forward unchanged.
 *
 * ---------------------------------------------------------------------------
 * IT ONLY APPEARS AT GATE 1
 * ---------------------------------------------------------------------------
 *
 * Draft is the gate whose whole purpose is "your brief is written down and
 * nothing has run yet". Offering an edit at gate 5 would mean a document had
 * already been built from words that no longer exist — so the way to edit from
 * anywhere else is to go back to Draft first, which destroys what came after
 * and says so before you press.
 *
 * `editBrief` writes a NEW gate-1 row rather than editing the old one, because
 * `run_gates` is append-only: what somebody asked for at 16:23 is a fact.
 */
export function BriefEditor({
  runId,
  prompt,
  filename,
  inputs,
  attachments,
  canEdit,
}: {
  runId: string;
  prompt: string;
  filename: string;
  inputs: string;
  attachments: { id: string; filename: string; hasText: boolean }[];
  canEdit: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draftPrompt, setDraftPrompt] = useState(prompt);
  const [draftFilename, setDraftFilename] = useState(filename);
  const [draftInputs, setDraftInputs] = useState(inputs);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const act = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) { setError(r.message ?? ""); return; }
      router.refresh();
    });

  return (
    <section className="mt-4">
      <div className="k-card p-4">
        <div className="flex items-center gap-2 flex-wrap mb-3">
          <h2 className="text-sm font-semibold">{t("factory.editBrief")}</h2>
          {!open && (
            <button
              type="button"
              className="k-btn-ghost px-3 py-1.5 text-xs ml-auto"
              disabled={!canEdit}
              onClick={() => setOpen(true)}
            >
              {t("common.edit")}
            </button>
          )}
        </div>

        {open ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                const r = await editBrief(runId, {
                  prompt: draftPrompt,
                  filename: draftFilename,
                  inputs: draftInputs,
                });
                if (r.ok) setOpen(false);
                return r;
              });
            }}
          >
            <label className="flex flex-col gap-1">
              <span className="text-xs k-muted">{t("factory.start.brief")}</span>
              <textarea
                className="k-select px-2.5 py-2 text-sm min-h-[90px]"
                value={draftPrompt}
                onChange={(e) => setDraftPrompt(e.target.value)}
              />
            </label>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs k-muted">{t("factory.start.filename")}</span>
                <input
                  className="k-select px-2.5 py-2 text-sm"
                  value={draftFilename}
                  onChange={(e) => setDraftFilename(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs k-muted">{t("factory.start.inputs")}</span>
                <textarea
                  className="k-select px-2.5 py-2 text-sm min-h-[62px] k-mono"
                  value={draftInputs}
                  onChange={(e) => setDraftInputs(e.target.value)}
                />
              </label>
            </div>
            <div className="flex items-center gap-2.5">
              <button type="submit" className="k-btn px-3.5 py-2 text-sm" disabled={pending}>
                {pending ? t("common.saving") : t("common.save")}
              </button>
              <button
                type="button"
                className="k-btn-ghost px-3 py-2 text-sm"
                disabled={pending}
                onClick={() => { setOpen(false); setError(null); }}
              >
                {t("common.cancel")}
              </button>
            </div>
          </form>
        ) : (
          <p className="text-sm leading-relaxed">{prompt}</p>
        )}

        {/* Attachments are editable at Draft too — the point of coming back is
            usually that the brief was missing something. */}
        <div className="mt-4 pt-3" style={{ borderTop: "1px solid var(--line)" }}>
          <div className="k-muted text-xs mb-2">{t("factory.attachments")}</div>
          {attachments.length > 0 && (
            <div className="flex flex-col gap-1 mb-2">
              {attachments.map((a) => (
                <div key={a.id} className="flex items-center gap-2 text-[12px]">
                  <span className="k-mono">{a.filename}</span>
                  {!a.hasText && <span className="k-chip k-chip-stale">{t("factory.noText")}</span>}
                  <button
                    type="button"
                    className="k-btn-ghost px-2 py-1 text-[11px] ml-auto"
                    disabled={pending || !canEdit}
                    onClick={() => act(() => detachFromRun(a.id))}
                  >
                    {t("factory.detach")}
                  </button>
                </div>
              ))}
            </div>
          )}
          <FilePicker
            label={t("factory.attach")}
            disabled={pending || !canEdit}
            chosenLabel={(names) => names.join(" · ")}
            onChange={(files) =>
              act(async () => {
                for (const file of files) {
                  const body = new FormData();
                  body.set("file", file);
                  const r = await attachToRun(runId, body);
                  if (!r.ok) return r;
                }
                return { ok: true };
              })
            }
          />
          <p className="k-muted text-[11px] mt-1.5">{t("factory.start.attachHint")}</p>
        </div>

        {error && (
          <p
            className="text-sm px-3 py-2 rounded mt-3"
            role="alert"
            style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
          >
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
