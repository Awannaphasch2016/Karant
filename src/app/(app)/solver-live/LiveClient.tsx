"use client";

/*
  PROTOTYPE — the live driver. A chat transcript that walks a REAL Factory V2
  run through the same server actions /factory-v2 uses, pausing at the
  DSL-declared decision points to raise Decision Surfaces.

  What is real here: startRun's runs row · advance's ribbon moves · every
  runStation model call (metered; budget enforced server-side) · every
  recordDecision run_events write · Verify's findings · the packaged archive.
  What is reused from the showcase: the surface COMPONENTS and the three
  presentation payloads (directions, narrowing, deletion options) — the
  product does not yet generate options, so the payloads are curated while
  the decisions they resolve are real.

  Choices STEER the run: every resolution is appended to the brief later
  stations receive, so picking "Editorial" genuinely changes what Execute
  writes. This is the wiring the showcase could not demonstrate.
*/

import { useCallback, useRef, useState } from "react";
import {
  startRun,
  advance,
  runStation,
  recordDecision,
  finishRun,
  packageRun,
} from "../factory-v2/actions";
import { FEATURE_DEVELOPMENT } from "@/lib/dsl/lines";
import { stationNumber, decisionPointId } from "@/lib/dsl/core";
import { SHOWCASE_ASKS, SUGGESTED_REQUEST } from "../solver-showcase/data";
import type { SurfaceSpec } from "../solver-showcase/spec";
import { SurfaceView } from "../solver-showcase/Surfaces";

/* The curated presentation payloads, picked from the showcase by kind. */
const PROTOTYPE_PAYLOADS = SHOWCASE_ASKS.filter((a) => a.payload.kind === "prototypes").map((a) => a.payload);
const SLIDER_PAYLOAD = SHOWCASE_ASKS.find((a) => a.payload.kind === "slider")!.payload;
const OPTIONS_PAYLOAD = SHOWCASE_ASKS.find((a) => a.payload.kind === "options")!.payload;

type Turn =
  | { seq: number; kind: "user"; text: string }
  | { seq: number; kind: "status"; text: string; crit?: boolean }
  | { seq: number; kind: "note"; station: number; stationName: string; text: string }
  | {
      seq: number;
      kind: "surface";
      surfaceId: string;
      decisionPoint: string;
      spec: SurfaceSpec;
      resolution?: string;
    }
  | { seq: number; kind: "download"; url: string; filename: string; bytes: number };

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

type Phase = "idle" | "running" | "waiting" | "done" | "failed";

const LINE = FEATURE_DEVELOPMENT;

export function LiveClient({ projects }: { projects: { id: string; name: string }[] }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [draft, setDraft] = useState(SUGGESTED_REQUEST);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const seqRef = useRef(0);
  const surfaceSeqRef = useRef(0);
  const resolverRef = useRef<((value: string) => void) | null>(null);

  const push = useCallback((t: DistributiveOmit<Turn, "seq">) => {
    setTurns((prev) => [...prev, { ...t, seq: seqRef.current++ } as Turn]);
  }, []);

  const status = useCallback((text: string, crit = false) => push({ kind: "status", text, crit }), [push]);

  /** Render a surface and suspend the driver until the person resolves it. */
  const askSurface = useCallback(
    (decisionPoint: string, spec: SurfaceSpec): Promise<string> => {
      const surfaceId = `live-s${++surfaceSeqRef.current}`;
      setPhase("waiting");
      return new Promise<string>((resolve) => {
        resolverRef.current = (value) => {
          setPhase("running");
          resolve(value);
        };
        push({ kind: "surface", surfaceId, decisionPoint, spec });
      });
    },
    [push],
  );

  const onResolve = useCallback((surfaceId: string, value: string) => {
    setTurns((prev) =>
      prev.map((t) =>
        t.kind === "surface" && t.surfaceId === surfaceId && !t.resolution ? { ...t, resolution: value } : t,
      ),
    );
    resolverRef.current?.(value);
    resolverRef.current = null;
  }, []);

  const drive = useCallback(
    async (brief: string) => {
      setPhase("running");
      const started = await startRun({
        workflowId: LINE.id,
        projectId,
        brief,
        modelId: null,
        wantsClaudeMd: false,
        outputName: "",
      });
      if (!started.ok) {
        status(`Could not start the run: ${started.message}`, true);
        setPhase("failed");
        return;
      }
      const runId = started.runId;
      status(`Run ${runId.slice(0, 8)} started — a real runs row; watch it walk on /agents.`);

      const decisions: string[] = [];
      const prior: { station: number; text: string }[] = [];
      let spentUsd = 0;
      let lastVerify: { blocking: number; checked: boolean | undefined; text: string } | null = null;

      const briefNow = () =>
        decisions.length ? `${brief}\n\nDecisions taken by the client (binding):\n${decisions.map((d) => `- ${d}`).join("\n")}` : brief;

      const callStation = async (station: number) => {
        const r = await runStation({
          runId,
          workflowId: LINE.id,
          station,
          brief: briefNow(),
          modelId: null,
          prior: prior.slice(-2),
        });
        if (r.ok) {
          prior.push({ station, text: r.text });
          spentUsd += r.usd;
        }
        return r;
      };

      const record = async (decisionId: string, station: number) => {
        const r = await recordDecision(runId, decisionId, station);
        if (!r.ok) status(`Decision was NOT recorded: ${r.message}`, true);
        else status(`${decisionPointId(LINE.id, decisionId)} recorded — a real run_events write.`);
        return r.ok;
      };

      for (const stationName of LINE.stations) {
        const n = stationNumber(stationName);
        const moved = await advance(runId, n);
        if (!moved.ok) {
          status(`Cannot advance to station ${n}: ${moved.message}`, true);
          setPhase("failed");
          return;
        }
        status(`Station ${n} · ${stationName} — running (a real model call)…`);

        if (stationName === "execute") {
          let done = false;
          let guard = 0;
          while (!done && guard < 6) {
            guard += 1;
            const r = await callStation(n);
            if (!r.ok) {
              status(`Execute failed: ${r.message}`, true);
              setPhase("failed");
              return;
            }
            status(
              `Execute pass ${r.iteration ?? guard}: ${r.files?.length ?? 0} files, ` +
                `${r.openItems?.length ?? 0} open items · $${spentUsd.toFixed(2)} spent`,
            );
            if (r.askRaised) {
              status("The loop stalled and raised its OWN ask (0056) — a person owns it on /asks now.", true);
              break;
            }
            done = r.done !== false;
          }
        } else {
          const r = await callStation(n);
          if (!r.ok) {
            status(`Station ${stationName} failed: ${r.message}`, true);
            setPhase("failed");
            return;
          }
          push({ kind: "note", station: n, stationName, text: r.text });

          if (stationName === "verify") {
            lastVerify = { blocking: r.blocking ?? 0, checked: r.checked, text: r.text };
            if ((r.blocking ?? 0) > 0) {
              const fix = await askSurface("verify raised this — an execution fact, not a decision point", {
                kind: "incident",
                finding: `${r.blocking} blocking finding(s) from reading the generated files`,
                detail: r.text.slice(0, 400),
                remediation: "Send the run back through one Execute repair pass, then Verify again.",
                actions: [
                  { id: "apply", label: "Apply repair pass" },
                  { id: "continue", label: "Continue anyway" },
                ],
              });
              if (fix === "apply") {
                status("Repair pass — Execute again with the findings as open items…");
                const again = await callStation(stationNumber("execute"));
                if (again.ok) status(`Repair Execute: ${again.files?.length ?? 0} files · $${spentUsd.toFixed(2)} spent`);
                const reverify = await callStation(n);
                if (reverify.ok) {
                  lastVerify = { blocking: reverify.blocking ?? 0, checked: reverify.checked, text: reverify.text };
                  push({ kind: "note", station: n, stationName, text: reverify.text });
                }
              }
            }
          }
        }

        /* The DSL-declared decision points at this station. */
        for (const d of LINE.decisions.filter((x) => x.at === stationName)) {
          const point = decisionPointId(LINE.id, d.id);

          if (d.id === "requirements_scope") {
            const v = await askSurface(point, SLIDER_PAYLOAD);
            decisions.push(`refunds above ${v} require manager approval`);
            await record(d.id, n);
          }

          if (d.id === "design_tradeoffs") {
            const direction = await askSurface(point, PROTOTYPE_PAYLOADS[0]);
            decisions.push(`design direction: ${direction}`);
            await record(d.id, n);
            const refine = await askSurface(point, PROTOTYPE_PAYLOADS[1]);
            decisions.push(`design refinement: ${refine}`);
            await record(d.id, n);
            const del = await askSurface(point, OPTIONS_PAYLOAD);
            decisions.push(`account deletion means: ${del}`);
            await record(d.id, n);
          }

          if (d.id === "release_readiness") {
            const verdict = await askSurface(point, {
              kind: "acceptance",
              evidence: [
                lastVerify
                  ? `Verify: ${lastVerify.blocking} blocking finding(s); ` +
                    (lastVerify.checked === false
                      ? "the checker did not understand this stack, so zero says nothing"
                      : lastVerify.checked
                        ? "the check ran"
                        : "no check ran")
                  : "Verify was not reached — absent, not zero",
                `Model spend this run: $${spentUsd.toFixed(2)} (metered to usage_ledger)`,
                "No test suite exists; no test-pass claim is made",
              ],
              banner:
                "The archive states its own provenance: its banner is chosen at pack time " +
                "from build.log, not from this card.",
              actions: [
                { id: "accept", label: "Accept — package the archive" },
                { id: "changes", label: "Request changes" },
              ],
            });
            if (verdict === "accept") {
              await record(d.id, n);
            } else {
              status("Changes requested — the run stays open on /factory-v2 for rework. Stopping here.");
              setPhase("done");
              return;
            }
          }
        }
      }

      const finished = await finishRun(runId);
      if (!finished.ok) status(`finishRun: ${finished.message}`, true);
      const packed = await packageRun({ runId, workflowId: LINE.id, brief: briefNow() });
      if (packed.ok) {
        push({ kind: "download", url: packed.url, filename: packed.filename, bytes: packed.bytes });
        status(`Done — archive packed from R2. Total model spend: $${spentUsd.toFixed(2)}.`);
      } else {
        status(`Packaging failed: ${packed.message}`, true);
      }
      setPhase("done");
    },
    [projectId, askSurface, push, status],
  );

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-3">
      <div className="space-y-2 min-h-64">
        {turns.length === 0 && (
          <p className="text-sm k-muted">
            Pick a project, press Send, and a real run starts. You reappear only where a decision needs you — and
            your choices are fed to every later station.
          </p>
        )}
        {turns.map((t) => (
          <TurnRow key={t.seq} turn={t} onResolve={onResolve} />
        ))}
        {phase === "running" && <p className="text-sm k-muted">factory running — real model call in flight…</p>}
      </div>

      <form
        className="flex gap-2 items-center"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (draft.trim() && projectId && phase === "idle") {
            push({ kind: "user", text: draft.trim() });
            void drive(draft.trim());
          }
        }}
      >
        <select
          className="k-card px-2 py-2 text-sm"
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          disabled={phase !== "idle"}
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          className="k-card flex-1 px-3 py-2 text-sm"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={phase !== "idle"}
        />
        <button type="submit" className="k-btn text-sm" disabled={phase !== "idle" || !projectId}>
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
      <p className="text-xs pl-1" style={turn.crit ? { color: "var(--crit)" } : undefined}>
        <span style={{ color: turn.crit ? "var(--crit)" : "var(--verify)" }}>●</span>{" "}
        <span className={turn.crit ? "" : "k-muted"}>{turn.text}</span>
      </p>
    );
  }
  if (turn.kind === "note") {
    return (
      <details className="k-card p-2">
        <summary className="text-xs k-muted cursor-pointer">
          Station {turn.station} · {turn.stationName} — what the model produced (click to read)
        </summary>
        <pre className="k-mono text-xs whitespace-pre-wrap mt-2">{turn.text.slice(0, 4000)}</pre>
      </details>
    );
  }
  if (turn.kind === "download") {
    return (
      <p className="k-card p-3 text-sm">
        <a href={turn.url} className="underline">
          {turn.filename}
        </a>{" "}
        <span className="k-muted k-tabular">({Math.round(turn.bytes / 1024)} KB — a real archive from R2)</span>
      </p>
    );
  }
  return (
    <SurfaceView
      spec={turn.spec}
      decisionPoint={turn.decisionPoint}
      resolution={turn.resolution}
      onResolve={(v) => onResolve(turn.surfaceId, v)}
    />
  );
}
