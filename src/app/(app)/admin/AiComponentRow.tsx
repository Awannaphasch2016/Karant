"use client";

import { useState, useTransition } from "react";
import { setComponentModel, clearComponentModel } from "./ai-actions";
import { NOT_READY_NOTE, PROVIDERS, type ProviderId, type Readiness } from "@/lib/ai/catalogue";
import { PROVIDER_NOTICE_VERSION, noticeFor } from "@/lib/ai/provider-notice";
import { useT } from "@/lib/i18n/provider";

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
            <strong>{NOT_READY_NOTE}</strong>
            {component.holdReason ? ` ${component.holdReason}` : null}
          </p>
        )}
      </td>

      {/* --- the disclosure, shown on EVERY enable ---------------------- */}
      {notice && awaitingOption ? (
        <td style={{ position: "absolute" }}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`notice-${component.id}`}
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4"
            style={{ background: "rgba(0,0,0,0.55)" }}
          >
            <div
              className="k-card my-8 max-w-2xl w-full p-6"
              style={{ borderTop: "4px solid var(--danger, #d33)" }}
            >
              <h2 id={`notice-${component.id}`} className="text-lg font-bold">
                {notice.title}
              </h2>

              <p
                className="text-sm mt-3 px-3 py-2 rounded"
                style={{
                  background: "var(--stale-bg)",
                  borderLeft: "3px solid var(--danger, #d33)",
                }}
              >
                {notice.lede}
              </p>

              <p className="text-xs k-muted mt-3">
                {t("ai.enablingLead")} <strong>{awaitingOption.label}</strong>{" "}
                {t("ai.enablingFor")} <strong>{component.label}</strong>.
              </p>

              <ul className="mt-4 space-y-3">
                {notice.points.map((pt) => (
                  <li key={pt.heading} className="text-sm">
                    <div className="font-bold">{pt.heading}</div>
                    <div className="k-muted mt-0.5">{pt.body}</div>
                  </li>
                ))}
              </ul>

              <p
                className="text-sm mt-5 px-3 py-2.5 rounded font-bold"
                style={{ background: "var(--stale-bg)", border: "1px solid var(--line)" }}
              >
                {notice.attestation}
              </p>

              {/* Stated plainly. The record is routinely mistaken for the agreement. */}
              <p className="text-xs k-muted mt-2">{notice.limits}</p>

              <p className="text-[11px] k-muted k-mono mt-3">
                {t("ai.recordedAgainst", { version: notice.version })}
              </p>

              <div className="flex gap-2 mt-5 flex-wrap">
                <button
                  type="button"
                  className="k-btn text-sm px-4 py-2"
                  disabled={pending}
                  onClick={() => {
                    const id = awaitingOption.id;
                    setAwaiting(null);
                    save(id, PROVIDER_NOTICE_VERSION);
                  }}
                >
                  {t("ai.enableConfirm")}
                </button>
                <button
                  type="button"
                  className="k-btn-ghost text-sm px-4 py-2"
                  disabled={pending}
                  onClick={() => setAwaiting(null)}
                >
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          </div>
        </td>
      ) : null}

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

        {msg && (
          <span className={`k-chip ${msg.ok ? "k-chip-verify" : "k-chip-crit"} mt-2`}>
            {msg.text}
          </span>
        )}
      </td>

      {/* --- provider + credentials ------------------------------------- */}
      <td className="px-4 py-3 align-top">
        <div className="text-sm">{component.providerLabel}</div>
        {component.providerConfigured ? (
          <span className="k-chip k-chip-verify mt-1">{t("ai.credentialsSet")}</span>
        ) : (
          <span className="k-chip k-chip-crit mt-1">{t("ai.envNotSet")}</span>
        )}
        <p className="k-muted text-[11px] mt-1.5 max-w-[22ch] leading-relaxed">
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
