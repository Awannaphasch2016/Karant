"use client";

import { useState, useTransition } from "react";
import { setComponentModel, clearComponentModel } from "./ai-actions";
import { PROVIDERS, type ProviderId, type Readiness } from "@/lib/ai/catalogue";
import { PROVIDER_NOTICE_VERSION, noticeFor } from "@/lib/ai/provider-notice";
import { useT } from "@/lib/i18n/provider";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export interface ModelOption {
  id: string;
  label: string;
  provider: string;
  note: string;
  readiness: Readiness;
}

export interface ComponentView {
  id: string;
  step: string;
  label: string;
  purpose: string;
  capability: string;
  defaultModelId: string;
  readiness: Readiness;
  holdReason?: string;
  costPerProjectUsd: number | null;
  /** What the org saved, or null when it is following the catalogue default. */
  savedModelId: string | null;
  options: ModelOption[];
  /** Whether the resolved model's provider has credentials on this deployment. */
  providerConfigured: boolean;
  providerLabel: string;
  providerNote: string;
}

export function AiComponentRow({
  component,
  canEdit,
}: {
  component: ComponentView;
  canEdit: boolean;
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState<string | null>(component.savedModelId);

  const effective = saved ?? component.defaultModelId;
  const held = component.readiness === "not_ready";

  /*
    A selection that adds a sub-processor is HELD, not saved.

    The picker's value moves optimistically in the browser, so the modal has to
    remember what was actually saved and put it back if the administrator
    declines — otherwise a cancelled disclosure leaves the screen showing a
    provider that is not in force.
  */
  const [awaiting, setAwaiting] = useState<string | null>(null);

  function save(value: string, noticeVersion?: string) {
    setMsg(null);
    start(async () => {
      const r = await setComponentModel(component.id, value, noticeVersion);
      if (r.ok) setSaved(value);
      setMsg({ ok: r.ok, text: r.message });
    });
  }

  function onPick(value: string) {
    setMsg(null);
    if (value === "__default__") {
      start(async () => {
        const r = await clearComponentModel(component.id);
        if (r.ok) setSaved(null);
        setMsg({ ok: r.ok, text: r.message });
      });
      return;
    }

    const chosen = component.options.find((o) => o.id === value);
    const provider = chosen ? PROVIDERS[chosen.provider as ProviderId] : undefined;

    /*
      EVERY TIME, not once per organisation.

      A one-off acknowledgement answers "has anyone here ever agreed"; the
      question an audit asks is "who turned this on, when, and what were they
      told". Re-shown on every enable, and every enable writes its own row.
    */
    if (provider?.needsAcknowledgement) {
      setAwaiting(value);
      return;
    }

    save(value);
  }

  const awaitingOption = awaiting ? component.options.find((o) => o.id === awaiting) : null;
  const notice = awaitingOption ? noticeFor(awaitingOption.provider as ProviderId) : null;

  return (
    <tr style={{ borderTop: "1px solid var(--line)" }}>
      {/* --- what it is ------------------------------------------------ */}
      <td className="px-4 py-3 align-top">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="k-mono text-[11px] k-muted">
            {t("ai.step", { step: component.step })}
          </span>
          <span className="font-bold">{component.label}</span>
          {held ? (
            <span className="k-chip k-chip-stale">{t("ai.notReady")}</span>
          ) : (
            <span className="k-chip k-chip-verify">{t("ai.ready")}</span>
          )}
        </div>
        <p className="k-muted text-xs mt-1 max-w-md leading-relaxed">{component.purpose}</p>

        {held && (
          <p
            className="text-xs mt-2 px-2 py-1.5 rounded"
            style={{
              background: "var(--stale-bg)",
              color: "var(--stale)",
              borderLeft: "2px solid var(--stale)",
            }}
          >
            {/* Through the dictionary. This rendered `NOT_READY_NOTE`, an English
                constant from the catalogue — a variable, so `no-hardcoded-ui-string`
                could not see it, and a Thai reader got an English sentence. */}
            <strong>{t("ai.notReadyNote")}</strong>
            {component.holdReason ? ` ${component.holdReason}` : null}
          </p>
        )}
      </td>

      {/* --- which model ------------------------------------------------ */}
      <td className="px-4 py-3 align-top">
        <select
          className="k-select text-sm px-2 py-1 w-full"
          value={awaiting ?? saved ?? "__default__"}
          disabled={!canEdit || pending}
          onChange={(e) => onPick(e.target.value)}
          aria-label={t("ai.modelForAria", { component: component.label })}
        >
          <option value="__default__">
            {t("ai.systemDefault")}{" "}
            {component.options.find((o) => o.id === component.defaultModelId)?.label ??
              component.defaultModelId}
          </option>
          {component.options.map((o) => (
            /*
              A held model is shown but NOT selectable. Listing it matters —
              an operator should see that Azure exists and why it is unavailable
              — but offering it as a choice that silently does nothing does not.
            */
            <option key={o.id} value={o.id} disabled={o.readiness === "not_ready"}>
              {o.label}
              {o.readiness === "not_ready" ? t("ai.notReadySuffix") : ""}
            </option>
          ))}
        </select>

        <div className="k-muted text-xs mt-1.5 leading-relaxed">
          {component.options.find((o) => o.id === effective)?.note}
        </div>

        {saved === null && (
          <div className="k-muted text-[11px] mt-1">
            {t("ai.notSet")}
          </div>
        )}

        {/*
          A SENTENCE, SO IT WRAPS. This was a `k-chip`, and `.k-chip` is
          `white-space: nowrap` — built for a two-word state, not a message. The
          refusal for a held model is `act.ai.onHold` plus up to 240 characters
          of the hold reason, so one refused pick laid a single unbreakable line
          across this column and pushed the whole table wide of its card.
        */}
        {msg && (
          <p
            className="text-xs mt-2 px-2 py-1.5 rounded leading-relaxed"
            role={msg.ok ? "status" : "alert"}
            style={msg.ok
              ? { background: "var(--verify-bg)", color: "var(--verify)" }
              : { background: "var(--crit-bg)", color: "var(--crit)" }}
          >
            {msg.text}
          </p>
        )}

        {/*
          THE SUB-PROCESSOR NOTICE, ON THE ONE CONFIRMATION SURFACE.

          It was a hand-rolled modal rendered as its own `<td>` whenever it was
          open — so the row carried five cells under four headers — with no
          Escape, no focus trap, nothing making the page behind it inert, and a
          red border from `var(--danger, #d33)`, a token that has never existed.

          It lives inside this cell now because a `<dialog>` directly inside a
          `<tr>` is invalid nesting: the HTML parser hoists it out of the row,
          and the server markup then disagrees with the client's. `showModal()`
          lifts it into the top layer, so where it sits in the table is
          irrelevant to where it appears.

          Destructive tone, which focuses CANCEL: the decision here is whether a
          client's documents may leave for another company, and the Enter key of
          someone who opened this by accident must not answer it.
        */}
        <ConfirmDialog
          open={Boolean(notice && awaitingOption)}
          tone="destructive"
          wide
          busy={pending}
          title={notice?.title ?? ""}
          body={notice?.lede ?? ""}
          confirmLabel={t("ai.enableConfirm")}
          onCancel={() => setAwaiting(null)}
          onConfirm={() => {
            const id = awaitingOption?.id;
            setAwaiting(null);
            if (id) save(id, PROVIDER_NOTICE_VERSION);
          }}
        >
          {notice && awaitingOption && (
            <>
              <p className="k-modal-note">
                {t("ai.enablingLead")} <strong>{awaitingOption.label}</strong>{" "}
                {t("ai.enablingFor")} <strong>{component.label}</strong>
              </p>
              <dl className="k-modal-points">
                {notice.points.map((pt) => (
                  <div key={pt.heading}>
                    <dt>{pt.heading}</dt>
                    <dd>{pt.body}</dd>
                  </div>
                ))}
              </dl>
              <p className="k-modal-attest">{notice.attestation}</p>
              {/* Stated plainly. The record is routinely mistaken for the agreement. */}
              <p className="k-modal-note mt-2">{notice.limits}</p>
              <p className="k-modal-note k-mono">
                {t("ai.recordedAgainst", { version: notice.version })}
              </p>
            </>
          )}
        </ConfirmDialog>
      </td>

      {/* --- provider + credentials ------------------------------------- */}
      <td className="px-4 py-3 align-top">
        <div className="text-sm">{component.providerLabel}</div>
        {component.providerConfigured ? (
          <span className="k-chip k-chip-verify mt-1">{t("ai.credentialsSet")}</span>
        ) : (
          <span className="k-chip k-chip-crit mt-1">{t("ai.envNotSet")}</span>
        )}
        {/* No `max-w-[22ch]` of its own. The column is sized by the table now,
            and a 22-character cap inside a column that had grown to 400px left
            a narrow stripe of text beside empty space. */}
        <p className="k-muted text-[11px] mt-1.5 leading-relaxed">
          {component.providerNote}
        </p>
      </td>

      {/* --- cost -------------------------------------------------------- */}
      <td className="px-4 py-3 align-top k-mono text-xs k-tabular whitespace-nowrap">
        {component.costPerProjectUsd === null ? (
          <span className="k-muted">{t("ai.metered")}</span>
        ) : component.costPerProjectUsd === 0 ? (
          <span style={{ color: "var(--verify)" }}>$0</span>
        ) : (
          <span style={{ color: "var(--stale)" }}>
            ~${component.costPerProjectUsd.toFixed(2)}
          </span>
        )}
        <div className="k-muted text-[10px] mt-0.5">{t("ai.perProject")}</div>
      </td>
    </tr>
  );
}
