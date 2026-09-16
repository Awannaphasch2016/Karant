"use client";

/*
  The Decision Surface renderings — interactive while unresolved, locked once
  resolved.

  LIFTED from `src/app/(app)/solver-showcase/Surfaces.tsx` (copied, not moved —
  the prototypes under solver-showcase and solver-live keep their own copy and
  keep working). Two things changed on the way out of dev-only: every label a
  reader sees goes through `useT()` (the prototype carried English literals,
  which `no-hardcoded-ui-string` refuses under src/components/), and `busy`
  disables the buttons while a server action is in flight — a disabled button
  with its label, never a spinner (FACTORY.md §12).
*/

import { useState } from "react";
import { useT } from "@/lib/i18n/provider";
import type { SurfaceSpec } from "./surface-spec";

export function SurfaceView({
  spec,
  decisionPoint,
  resolution,
  busy = false,
  onResolve,
}: {
  spec: SurfaceSpec;
  decisionPoint: string;
  resolution?: string;
  busy?: boolean;
  onResolve: (value: string) => void;
}) {
  const t = useT();
  return (
    <div className="k-card p-3 space-y-3" style={{ borderColor: resolution ? "var(--line)" : "var(--verify)" }}>
      <div className="flex items-center justify-between gap-2">
        {/* `.k-chip` is `white-space: nowrap`, and a decision point runs to 42
            characters — in a `justify-between` row it pushed the state chip off
            the card. It shrinks and ellipses now; the full value is the title. */}
        <span className="k-chip k-chip-quiet k-mono text-xs truncate min-w-0" title={decisionPoint}>{decisionPoint}</span>
        {resolution ? (
          <span className="k-chip k-chip-verify text-xs">{t("thread.surface.resolved", { value: resolution })}</span>
        ) : (
          <span className="k-chip k-chip-stale text-xs">{t("thread.surface.waiting")}</span>
        )}
      </div>
      <SurfaceBody spec={spec} resolution={resolution} busy={busy} onResolve={onResolve} />
    </div>
  );
}

function SurfaceBody({
  spec,
  resolution,
  busy,
  onResolve,
}: {
  spec: SurfaceSpec;
  resolution?: string;
  busy: boolean;
  onResolve: (value: string) => void;
}) {
  const t = useT();
  const locked = Boolean(resolution) || busy;

  if (spec.kind === "prototypes") {
    return (
      <div className="space-y-2">
        <p className="text-sm">{spec.question}</p>
        {/* TWO UP BEFORE THREE. A Tailwind breakpoint reads the VIEWPORT, and
            this component renders inside a column the workflow rail has
            already taken 240px from — at `sm` (640px) that column is under
            400px wide and `grid-cols-3` gave three cards too narrow for
            their own labels. Three only once there is room for three. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {spec.choices.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={locked}
              onClick={() => onResolve(c.id)}
              className={locked ? "k-card p-2 text-left" : "k-card k-card-pick p-2 text-left"}
              style={{ opacity: locked && resolution !== c.id ? 0.35 : 1 }}
            >
              <div className="h-16 rounded mb-2" style={{ background: c.accent }} />
              <p className="text-sm font-medium">{c.label}</p>
              <p className="text-xs k-muted">{c.note}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (spec.kind === "slider") {
    return <SliderBody spec={spec} locked={locked} resolution={resolution} onResolve={onResolve} />;
  }

  if (spec.kind === "options") {
    return (
      <div className="space-y-2">
        <p className="text-sm">{spec.question}</p>
        {/* TWO UP BEFORE THREE. A Tailwind breakpoint reads the VIEWPORT, and
            this component renders inside a column the workflow rail has
            already taken 240px from — at `sm` (640px) that column is under
            400px wide and `grid-cols-3` gave three cards too narrow for
            their own labels. Three only once there is room for three. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {spec.cards.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={locked}
              onClick={() => onResolve(c.id)}
              className={locked ? "k-card p-2 text-left" : "k-card k-card-pick p-2 text-left"}
              style={{ opacity: locked && resolution !== c.id ? 0.35 : 1 }}
            >
              <p className="text-sm font-medium mb-1">{c.label}</p>
              <ul className="text-xs k-muted space-y-0.5">
                {c.implications.map((im, i) => (
                  <li key={i}>· {im}</li>
                ))}
              </ul>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (spec.kind === "incident") {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium" style={{ color: "var(--crit)" }}>
          {t("thread.surface.blocking")}
        </p>
        <p className="k-mono text-xs k-card p-2">{spec.finding}</p>
        <p className="text-xs k-muted whitespace-pre-wrap">{spec.detail}</p>
        <p className="k-mono text-xs k-card p-2">{spec.remediation}</p>
        <div className="flex gap-2 flex-wrap">
          {spec.actions.map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={locked}
              onClick={() => onResolve(a.id)}
              className={a.id === "apply" ? "k-btn text-sm" : "k-btn-ghost text-sm"}
              style={{ opacity: locked && resolution !== a.id ? 0.35 : 1 }}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("thread.surface.acceptance")}</p>
      <ul className="text-xs space-y-1">
        {spec.evidence.map((e, i) => (
          <li key={i}>· {e}</li>
        ))}
      </ul>
      <pre className="k-mono text-xs k-card p-2 whitespace-pre-wrap">{spec.banner}</pre>
      <div className="flex gap-2 flex-wrap">
        {spec.actions.map((a) => (
          <button
            key={a.id}
            type="button"
            disabled={locked}
            onClick={() => onResolve(a.id)}
            className={a.id === "accept" ? "k-btn text-sm" : "k-btn-ghost text-sm"}
            style={{ opacity: locked && resolution !== a.id ? 0.35 : 1 }}
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SliderBody({
  spec,
  locked,
  resolution,
  onResolve,
}: {
  spec: Extract<SurfaceSpec, { kind: "slider" }>;
  locked: boolean;
  resolution?: string;
  onResolve: (value: string) => void;
}) {
  const t = useT();
  const [value, setValue] = useState(spec.min);
  const [chain, setChain] = useState(spec.chains[0]?.id ?? "");

  return (
    <div className="space-y-2">
      <p className="text-sm">{spec.question}</p>
      {locked ? (
        <p className="text-sm k-tabular">{resolution}</p>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={spec.min}
              max={spec.max}
              step={spec.step}
              value={value}
              onChange={(e) => setValue(Number(e.target.value))}
              className="flex-1"
            />
            <span className="k-tabular text-sm w-24 text-right">
              {spec.unit}
              {value.toLocaleString("en-GB")}
            </span>
          </div>
          <div className="flex gap-3 flex-wrap">
            {spec.chains.map((c) => (
              <label key={c.id} className="text-xs flex items-center gap-1">
                <input type="radio" name="chain" checked={chain === c.id} onChange={() => setChain(c.id)} />
                {c.label}
              </label>
            ))}
          </div>
          <button
            type="button"
            className="k-btn text-sm"
            onClick={() => onResolve(`${spec.unit}${value.toLocaleString("en-GB")} · ${chain}`)}
          >
            {t("thread.surface.confirmThreshold")}
          </button>
        </>
      )}
    </div>
  );
}
