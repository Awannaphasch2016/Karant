"use client";

/*
  PROTOTYPE — the #71 showcase transcript, driven by the DSL.

  The steps come from showcaseFor(FEATURE_DEVELOPMENT, …): the org model
  contributes the decision-point ids, station placement and judgment shapes,
  and validates that no ask invents vocabulary; data.ts supplies everything
  the model cannot say. The findings panel at the top renders EXACTLY the
  divergences showcaseFor measured — the isolation gap, on screen.

  Strings are hard-coded: this route is a prototype and must not merge as-is
  (guards would rightly fail it). Pacing is setTimeout — infrastructure's
  stand-in for run_events polling.
*/

import { useCallback, useEffect, useRef, useState } from "react";
import { FEATURE_DEVELOPMENT } from "@/lib/dsl/lines";
import { showcaseFor, type ShowcaseStep, type ShowcaseSurface } from "@/lib/dsl/scenario";
import { SHOWCASE_ASKS, SHOWCASE_CLOSING, SUGGESTED_REQUEST } from "./data";
import type { SurfaceSpec } from "./spec";
import { SurfaceView } from "./Surfaces";
import { buildDemoRepo } from "./repo";

const SHOWCASE = showcaseFor<SurfaceSpec>(FEATURE_DEVELOPMENT, {
  asks: SHOWCASE_ASKS,
  interruptionShape: "approval",
  closing: SHOWCASE_CLOSING,
});

type Turn =
  | { seq: number; kind: "user"; text: string }
  | { seq: number; kind: "status"; text: string }
  | { seq: number; kind: "surface"; surface: ShowcaseSurface<SurfaceSpec>; resolution?: string };

type Phase = "idle" | "advancing" | "waiting" | "done";

/** Omit that distributes over a union, so each turn variant keeps its shape. */
type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

export function ShowcaseClient() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [draft, setDraft] = useState(SUGGESTED_REQUEST);
  const [repo, setRepo] = useState<{ filename: string; url: string; bytes: number } | null>(null);
  const stepRef = useRef(0);
  const seqRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const push = useCallback((t: DistributiveOmit<Turn, "seq">) => {
    setTurns((prev) => [...prev, { ...t, seq: seqRef.current++ } as Turn]);
  }, []);

  const runStep = useCallback(
    (index: number) => {
      const step: ShowcaseStep<SurfaceSpec> | undefined = SHOWCASE.steps[index];
      if (!step) {
        setPhase("done");
        return;
      }
      setPhase("advancing");
      step.statuses.forEach((text, i) => {
        setTimeout(() => push({ kind: "status", text }), 650 * (i + 1));
      });
      setTimeout(() => {
        if (step.surface) {
          push({ kind: "surface", surface: step.surface });
          setPhase("waiting");
        } else {
          setPhase("done");
        }
      }, 650 * (step.statuses.length + 1));
    },
    [push],
  );

  const resolve = useCallback(
    (surfaceId: string, value: string) => {
      setTurns((prev) =>
        prev.map((t) =>
          t.kind === "surface" && t.surface.surfaceId === surfaceId && !t.resolution
            ? { ...t, resolution: value }
            : t,
        ),
      );
      stepRef.current += 1;
      runStep(stepRef.current);
    },
    [runStep],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns.length, repo]);

  /*
    The archive the run "produced" — built client-side, since this route
    persists nothing. Runs once, when the closing status has already landed
    (see showcaseFor's trailing step), and is never re-entered: nothing here
    ever moves `phase` back off "done".
  */
  useEffect(() => {
    if (phase !== "done") return;
    const brief = turns.find((t) => t.kind === "user")?.text ?? SUGGESTED_REQUEST;
    const decisions: { label: string; value: string }[] = [];
    for (const t of turns) {
      if (t.kind === "surface" && t.resolution) {
        decisions.push({ label: t.surface.decisionPoint ?? "interruption remediation", value: t.resolution });
      }
    }
    const { filename, blob } = buildDemoRepo({ brief, decisions });
    const url = URL.createObjectURL(blob);
    setRepo({ filename, url, bytes: blob.size });
    return () => URL.revokeObjectURL(url);
  }, [phase]);

  /*
    The gap panel is engineering telemetry — the whole point for the DSL team,
    noise for a client. Hidden unless ?internal=1, so the client-facing demo
    opens straight at the chat while the measurement stays one query param away.
  */
  const showInternal =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("internal") === "1";

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-3">
      {/* The gap, measured by showcaseFor and shown rather than buried. */}
      {showInternal && (
        <div className="k-card p-3">
          <p className="text-sm font-medium mb-1">
            What the organization model could not derive about this scenario ({SHOWCASE.findings.length})
          </p>
          <ul className="text-xs k-muted space-y-1">
            {SHOWCASE.findings.map((f, i) => (
              <li key={i}>· {f}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2 min-h-64">
        {turns.length === 0 && (
          <p className="text-sm k-muted">One request goes in; you reappear only where a decision needs you.</p>
        )}
        {turns.map((t) => (
          <TurnRow key={t.seq} turn={t} onResolve={resolve} />
        ))}
        {phase === "advancing" && <p className="text-sm k-muted">factory working…</p>}
        {repo && (
          <div className="k-card p-3 space-y-1.5" style={{ borderColor: "var(--verify)" }}>
            <p className="text-sm font-medium" style={{ color: "var(--verify)" }}>
              Repository ready ({(repo.bytes / 1024).toFixed(1)} KB)
            </p>
            <p className="text-xs k-muted">
              Generated in your browser for this demo — nothing was uploaded or persisted.
            </p>
            <a href={repo.url} download={repo.filename} className="k-btn text-sm inline-block">
              Download repository
            </a>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (draft.trim() && phase === "idle" && stepRef.current === 0 && seqRef.current === 0) {
            push({ kind: "user", text: draft.trim() });
            runStep(0);
          }
        }}
      >
        <textarea
          className="k-card flex-1 px-3 py-2 text-sm resize-none"
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          disabled={phase !== "idle"}
        />
        <button type="submit" className="k-btn text-sm px-4" disabled={phase !== "idle"}>
          Send
        </button>
      </form>
    </div>
  );
}

function TurnRow({ turn, onResolve }: { turn: Turn; onResolve: (id: string, v: string) => void }) {
  if (turn.kind === "user") {
    return (
      <div className="flex justify-end">
        <p className="k-card px-3 py-2 text-sm max-w-[85%]">{turn.text}</p>
      </div>
    );
  }
  if (turn.kind === "status") {
    return (
      <p className="text-xs k-muted pl-1">
        <span style={{ color: "var(--verify)" }}>●</span> {turn.text}
      </p>
    );
  }
  const s = turn.surface;
  return (
    <SurfaceView
      spec={s.payload}
      decisionPoint={`${s.decisionPoint ?? "reason: loop — no decision_point"} · ${s.shape}`}
      resolution={turn.resolution}
      onResolve={(v) => onResolve(s.surfaceId, v)}
    />
  );
}
