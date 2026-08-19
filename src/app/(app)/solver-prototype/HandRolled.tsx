"use client";

/*
  PROTOTYPE — THROWAWAY. Variant A: hand-rolled transcript.

  The transcript is a plain map over typed events — the same shape a reducer
  over `run_events` + `asks` would produce. Nothing imported.
*/

import { useEffect, useRef, useState } from "react";
import { useSolverRun, SUGGESTED_REQUEST, type SolverEvent } from "@/lib/solver/prototype/model";
import { SurfaceView } from "./Surfaces";

export function HandRolled() {
  const { events, phase, start, resolve } = useSolverRun();
  const [draft, setDraft] = useState(SUGGESTED_REQUEST);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events.length]);

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-3">
      <div className="space-y-2 min-h-64">
        {events.length === 0 && (
          <p className="text-sm k-muted">One request goes in; you reappear only where a decision needs you.</p>
        )}
        {events.map((e) => (
          <EventRow key={e.seq} event={e} onResolve={resolve} />
        ))}
        {phase === "advancing" && <p className="text-sm k-muted">factory working…</p>}
        <div ref={endRef} />
      </div>

      <form
        className="flex gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (draft.trim() && phase === "idle") start(draft.trim());
        }}
      >
        <input
          className="k-card flex-1 px-3 py-2 text-sm"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={phase !== "idle"}
        />
        <button type="submit" className="k-btn text-sm" disabled={phase !== "idle"}>
          Send
        </button>
      </form>
    </div>
  );
}

function EventRow({ event, onResolve }: { event: SolverEvent; onResolve: (id: string, v: string) => void }) {
  if (event.kind === "user") {
    return (
      <div className="flex justify-end">
        <p className="k-card px-3 py-2 text-sm max-w-[85%]">{event.text}</p>
      </div>
    );
  }
  if (event.kind === "status") {
    return (
      <p className="text-xs k-muted pl-1">
        <span style={{ color: "var(--verify)" }}>●</span> {event.text}
      </p>
    );
  }
  return (
    <SurfaceView
      spec={event.spec}
      decisionPoint={event.decisionPoint}
      resolution={event.resolution?.value}
      onResolve={(v) => onResolve(event.surfaceId, v)}
    />
  );
}
