/*
  Decision Surface content types — what a surface SHOWS.

  LIFTED from `src/app/(app)/solver-showcase/spec.ts` (copied, not moved: the
  dev-only prototypes keep working against their own copy). The org model
  (src/lib/dsl) knows only the judgment SHAPE; these payloads are deliberately
  opaque to it. The product does not yet GENERATE `prototypes`, `slider` or
  `options` payloads — the conversation page uses `incident` (from Verify's
  persisted-by-reading findings) and `acceptance` (from facts the run wrote
  down) and nothing curated.
*/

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
