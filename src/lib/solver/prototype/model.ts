/*
  PROTOTYPE — THROWAWAY. Branch `proto/solver-surfaces`, never main.

  Question under test (issue #71): can a chat transcript carry the five typed
  Decision Surfaces — turns that arrive WITHOUT the user typing, that accept
  input, and that lock once resolved? Two rendering substrates are compared on
  /solver-prototype (?impl=handroll | ?impl=assistant-ui); BOTH consume this
  file, so the comparison is about the substrate and nothing else.

  Everything here is in-memory and scripted. No `runs` row, no `asks` row, no
  model call. The decision-point ids are the real feature_development ones so
  the shapes match what 0060 would accept, but nothing is written anywhere.

  Strings are deliberately hard-coded — this file must never pass `guards`
  because it must never merge.
*/

import { useCallback, useRef, useState } from "react";
import { AI_DRAFT_BANNER_BUILT } from "@/lib/ai/draft-banner";

export type SurfaceSpec =
  | {
      kind: "prototypes";
      question: string;
      choices: { id: string; label: string; note: string; accent: string }[];
    }
  | {
      kind: "slider";
      question: string;
      min: number;
      max: number;
      step: number;
      unit: string;
      chains: { id: string; label: string }[];
    }
  | {
      kind: "options";
      question: string;
      cards: { id: string; label: string; implications: string[] }[];
    }
  | {
      kind: "incident";
      finding: string;
      detail: string;
      remediation: string;
      actions: { id: string; label: string }[];
    }
  | {
      kind: "acceptance";
      evidence: string[];
      banner: string;
      actions: { id: string; label: string }[];
    };

export type SolverEvent =
  | { seq: number; kind: "user"; text: string }
  | { seq: number; kind: "status"; text: string }
  | {
      seq: number;
      kind: "surface";
      surfaceId: string;
      decisionPoint: string;
      spec: SurfaceSpec;
      resolution?: { value: string };
    };

type Step = { statuses: string[]; surface?: Omit<Extract<SolverEvent, { kind: "surface" }>, "seq" | "kind"> };

/* The scripted run — the five surfaces of issue #71, plus the B1/B2/B3
   narrowing round. Surface 4's finding is run 7450ad44's real one. */
const SCRIPT: Step[] = [
  {
    statuses: [
      "Run started — feature_development, station 1 · Intake",
      "Station 2 · Interpret — 7 obligations extracted verbatim from the brief",
      "Station 5 · Decide — “professional and modern” is underspecified; raising an ask",
    ],
    surface: {
      surfaceId: "s1",
      decisionPoint: "feature_development.design_tradeoffs",
      spec: {
        kind: "prototypes",
        question: "Three directions for the portal's look. Pick the closest.",
        choices: [
          { id: "A", label: "A — Institutional", note: "dense tables, muted palette", accent: "#3b5b52" },
          { id: "B", label: "B — Product-modern", note: "cards, generous whitespace", accent: "#2f6db3" },
          { id: "C", label: "C — Editorial", note: "large type, single column", accent: "#8a5a2f" },
        ],
      },
    },
  },
  {
    statuses: ["Narrowing within your pick — three refinements"],
    surface: {
      surfaceId: "s1b",
      decisionPoint: "feature_development.design_tradeoffs",
      spec: {
        kind: "prototypes",
        question: "Within that direction — which refinement?",
        choices: [
          { id: "B1", label: "B1 — Cool neutrals", note: "blue-grey chrome", accent: "#4a6f8f" },
          { id: "B2", label: "B2 — Warm neutrals", note: "sand chrome, blue accents", accent: "#8f7a4a" },
          { id: "B3", label: "B3 — High contrast", note: "ink chrome, white cards", accent: "#22302b" },
        ],
      },
    },
  },
  {
    statuses: [
      "Direction recorded — resuming",
      "Station 4 · Plan — “managers approve expensive refunds” needs a threshold",
    ],
    surface: {
      surfaceId: "s2",
      decisionPoint: "feature_development.requirements_scope",
      spec: {
        kind: "slider",
        question: "Refunds above what amount require a manager?",
        min: 500,
        max: 20000,
        step: 500,
        unit: "฿",
        chains: [
          { id: "single", label: "One manager approves" },
          { id: "dual", label: "Manager + finance above 3× threshold" },
        ],
      },
    },
  },
  {
    statuses: [
      "Threshold recorded — resuming",
      "Station 5 · Decide — “customers can delete their account” has three readings",
    ],
    surface: {
      surfaceId: "s3",
      decisionPoint: "feature_development.design_tradeoffs",
      spec: {
        kind: "options",
        question: "What does “delete” mean here?",
        cards: [
          { id: "soft", label: "Soft delete", implications: ["Row kept, flagged", "Support can restore", "PDPA erasure NOT met"] },
          { id: "anonymise", label: "Anonymise", implications: ["Orders kept, identity stripped", "Reporting intact", "Irreversible"] },
          { id: "hard", label: "Hard delete", implications: ["Row and orders gone", "Reporting loses history", "Strongest erasure claim"] },
        ],
      },
    },
  },
  {
    statuses: [
      "Deletion semantics recorded — resuming",
      "Station 8 · Execute — repository generated",
      "Station 9 · Verify — 1 blocking finding",
    ],
    surface: {
      surfaceId: "s4",
      decisionPoint: "feature_development.design_tradeoffs",
      spec: {
        kind: "incident",
        finding: "app/page.tsx imports through “@/” but tsconfig.json declares no “paths”",
        detail: "next build would fail with Module not found. (Run 7450ad44's real finding — nothing invented.)",
        remediation: 'tsconfig.json → add "baseUrl": "." and "paths": { "@/*": ["./*"] }',
        actions: [
          { id: "apply", label: "Apply remediation" },
          { id: "reject", label: "Reject — send back" },
        ],
      },
    },
  },
  {
    statuses: [
      "Remediation applied — Execute pass 2",
      "Station 9 · Verify — 0 blocking findings (checked, not absent)",
      "Station 11 · Confirm — acceptance",
    ],
    surface: {
      surfaceId: "s5",
      decisionPoint: "feature_development.release_readiness",
      spec: {
        kind: "acceptance",
        evidence: [
          "buildability: 0 blocking findings — the check RAN (absent and zero are different facts)",
          "build.log: next build exit 0 on the composing machine",
          "No test suite exists; no test-pass claim is made",
        ],
        banner: AI_DRAFT_BANNER_BUILT,
        actions: [
          { id: "accept", label: "Accept" },
          { id: "changes", label: "Request changes" },
          { id: "inspect", label: "Inspect evidence" },
        ],
      },
    },
  },
  { statuses: ["Accepted — run 764fce10-demo packaged. Archive ready."] },
];

export type SolverPhase = "idle" | "advancing" | "waiting" | "done";

/** Omit that distributes over a union, so each event variant keeps its shape. */
type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

/**
 * The scripted driver. Turns arrive on their own (timeouts stand in for
 * `run_events` polling); `resolve` answers the pending surface and the run
 * moves on. Both variants call exactly this.
 */
export function useSolverRun() {
  const [events, setEvents] = useState<SolverEvent[]>([]);
  const [phase, setPhase] = useState<SolverPhase>("idle");
  const stepRef = useRef(0);
  const seqRef = useRef(0);

  const push = useCallback((e: DistributiveOmit<SolverEvent, "seq">) => {
    setEvents((prev) => [...prev, { ...e, seq: seqRef.current++ } as SolverEvent]);
  }, []);

  const runStep = useCallback(
    (index: number) => {
      const step = SCRIPT[index];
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
          push({ kind: "surface", ...step.surface });
          setPhase("waiting");
        } else {
          setPhase("done");
        }
      }, 650 * (step.statuses.length + 1));
    },
    [push],
  );

  const start = useCallback(
    (text: string) => {
      if (stepRef.current !== 0 || seqRef.current !== 0) return;
      push({ kind: "user", text });
      runStep(0);
    },
    [push, runStep],
  );

  const resolve = useCallback(
    (surfaceId: string, value: string) => {
      setEvents((prev) =>
        prev.map((e) =>
          e.kind === "surface" && e.surfaceId === surfaceId && !e.resolution
            ? { ...e, resolution: { value } }
            : e,
        ),
      );
      stepRef.current += 1;
      runStep(stepRef.current);
    },
    [runStep],
  );

  return { events, phase, start, resolve };
}

export const SUGGESTED_REQUEST =
  "Build us a customer portal from this brief: professional and modern; managers approve expensive refunds; customers can delete their account.";
