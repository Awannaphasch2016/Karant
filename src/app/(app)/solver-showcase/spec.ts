/*
  PROTOTYPE — presentation-layer surface content types for the #71 showcase.
  What a surface SHOWS. The org model (src/lib/dsl) knows only the judgment
  SHAPE; these payloads are deliberately opaque to it.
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
