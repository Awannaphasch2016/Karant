/*
  PROTOTYPE — the below-org half of the #71 showcase, in one file so the split
  is inspectable: EVERYTHING here is what the DSL's organization model could
  NOT derive, labeled by the layer it belongs to. The org half — decision-point
  ids, station numbers and names, judgment shapes, vocabulary validation —
  comes from src/lib/dsl via showcaseFor() in ShowcaseClient.tsx.

  Layers leaking here:
    execution     — the ask SEQUENCE, the narration facts (what Execute did,
                    what Verify found), the interruption (0056 loop ask), the
                    per-ask shape override on the deletion ask
    presentation  — every question, choice, implication and label
    infrastructure— the pacing lives in the driver's timeouts, not here
*/

import { AI_DRAFT_BANNER_BUILT } from "@/lib/ai/draft-banner";
import type { AskInstance } from "@/lib/dsl/scenario";
import type { SurfaceSpec } from "./spec";

export const SHOWCASE_ASKS: AskInstance<SurfaceSpec>[] = [
  {
    decision: "design_tradeoffs",
    narration: [
      "Run started — feature_development, station 1 · trigger",
      "Station 3 · interpret — 7 obligations extracted verbatim from the brief",
      "“professional and modern” is underspecified",
    ],
    payload: {
      kind: "prototypes",
      question: "Three directions for the portal's look. Pick the closest.",
      choices: [
        { id: "A", label: "A — Institutional", note: "dense tables, muted palette", accent: "#3b5b52" },
        { id: "B", label: "B — Product-modern", note: "cards, generous whitespace", accent: "#2f6db3" },
        { id: "C", label: "C — Editorial", note: "large type, single column", accent: "#8a5a2f" },
      ],
    },
  },
  {
    /* The SAME decision asked again — multiplicity the org model cannot say. */
    decision: "design_tradeoffs",
    narration: ["Narrowing within your pick — three refinements"],
    payload: {
      kind: "prototypes",
      question: "Within that direction — which refinement?",
      choices: [
        { id: "B1", label: "B1 — Cool neutrals", note: "blue-grey chrome", accent: "#4a6f8f" },
        { id: "B2", label: "B2 — Warm neutrals", note: "sand chrome, blue accents", accent: "#8f7a4a" },
        { id: "B3", label: "B3 — High contrast", note: "ink chrome, white cards", accent: "#22302b" },
      ],
    },
  },
  {
    /* Station 3 asked AFTER station 6 — execution reorders; the model cannot. */
    decision: "requirements_scope",
    narration: ["Direction recorded — resuming", "“managers approve expensive refunds” needs a threshold"],
    payload: {
      kind: "slider",
      question: "Refunds above what amount require a manager?",
      min: 500,
      max: 20000,
      step: 500,
      unit: "฿", // guard-allow:no-thai-in-ui — showcase fixture; a baht amount is data, not a label
      chains: [
        { id: "single", label: "One manager approves" },
        { id: "dual", label: "Manager + finance above 3× threshold" },
      ],
    },
  },
  {
    /* Declared "comparison" on the line, asked as "selection" — the shape
       belongs to the ask instance. */
    decision: "design_tradeoffs",
    shape: "selection",
    narration: ["Threshold recorded — resuming", "“customers can delete their account” has three readings"],
    payload: {
      kind: "options",
      question: "What does “delete” mean here?",
      cards: [
        { id: "soft", label: "Soft delete", implications: ["Row kept, flagged", "Support can restore", "PDPA erasure NOT met"] },
        { id: "anonymise", label: "Anonymise", implications: ["Orders kept, identity stripped", "Reporting intact", "Irreversible"] },
        { id: "hard", label: "Hard delete", implications: ["Row and orders gone", "Reporting loses history", "Strongest erasure claim"] },
      ],
    },
  },
  {
    /* 0056's loop ask: reason='loop', decision_point NULL. No decision id
       exists for this — the org vocabulary has no word for an interruption. */
    decision: null,
    narration: [
      "Station 8 · execute — repository generated",
      "Station 9 · verify — 1 blocking finding",
    ],
    payload: {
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
  {
    decision: "release_readiness",
    narration: [
      "Remediation applied — Execute pass 2",
      "Station 9 · verify — 0 blocking findings (checked, not absent)",
    ],
    payload: {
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
];

export const SHOWCASE_CLOSING = ["Accepted — run 764fce10-demo packaged. Archive ready."];

export const SUGGESTED_REQUEST =
  "Build us a customer portal from this brief: professional and modern; managers approve expensive refunds; customers can delete their account.";
