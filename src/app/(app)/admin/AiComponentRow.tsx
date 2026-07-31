"use client";

import { useState, useTransition } from "react";
import { setComponentModel, clearComponentModel } from "./ai-actions";
import { NOT_READY_NOTE, type Readiness } from "@/lib/ai/catalogue";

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
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState<string | null>(component.savedModelId);

  const effective = saved ?? component.defaultModelId;
  const held = component.readiness === "not_ready";

  function onPick(value: string) {
    setMsg(null);
    start(async () => {
      if (value === "__default__") {
        const r = await clearComponentModel(component.id);
        if (r.ok) setSaved(null);
        setMsg({ ok: r.ok, text: r.message });
        return;
      }
      const r = await setComponentModel(component.id, value);
      if (r.ok) setSaved(value);
      setMsg({ ok: r.ok, text: r.message });
    });
  }

  return (
    <tr style={{ borderTop: "1px solid var(--line)" }}>
      {/* --- what it is ------------------------------------------------ */}
      <td className="px-4 py-3 align-top">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="k-mono text-[11px] k-muted">Step {component.step}</span>
          <span className="font-bold">{component.label}</span>
          {held ? (
            <span className="k-chip k-chip-stale">not ready</span>
          ) : (
            <span className="k-chip k-chip-verify">ready</span>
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

      {/* --- which model ------------------------------------------------ */}
      <td className="px-4 py-3 align-top">
        <select
          className="k-select text-sm px-2 py-1 w-full"
          value={saved ?? "__default__"}
          disabled={!canEdit || pending}
          onChange={(e) => onPick(e.target.value)}
          aria-label={`Model for ${component.label}`}
        >
          <option value="__default__">
            System default ·{" "}
            {component.options.find((o) => o.id === component.defaultModelId)?.label ??
              component.defaultModelId}
          </option>
          {component.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
              {o.readiness === "not_ready" ? " (not ready)" : ""}
            </option>
          ))}
        </select>

        <div className="k-muted text-xs mt-1.5 leading-relaxed">
          {component.options.find((o) => o.id === effective)?.note}
        </div>

        {saved === null && (
          <div className="k-muted text-[11px] mt-1">
            Not set — this follows the system default, including if that default changes later.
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
          <span className="k-chip k-chip-verify mt-1">credentials set</span>
        ) : (
          <span className="k-chip k-chip-crit mt-1">env not set</span>
        )}
        <p className="k-muted text-[11px] mt-1.5 max-w-[22ch] leading-relaxed">
          {component.providerNote}
        </p>
      </td>

      {/* --- cost -------------------------------------------------------- */}
      <td className="px-4 py-3 align-top k-mono text-xs k-tabular whitespace-nowrap">
        {component.costPerProjectUsd === null ? (
          <span className="k-muted">metered</span>
        ) : component.costPerProjectUsd === 0 ? (
          <span style={{ color: "var(--verify)" }}>$0</span>
        ) : (
          <span style={{ color: "var(--stale)" }}>
            ~${component.costPerProjectUsd.toFixed(2)}
          </span>
        )}
        <div className="k-muted text-[10px] mt-0.5">per project</div>
      </td>
    </tr>
  );
}
