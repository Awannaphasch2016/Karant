/** Shapes shared by the scenario catalogue and the runner. */

export type Resume = {
  runId: string;
  workflowId: string;
  brief: string;
  projectId: string;
  station: number;
  pass: number;
  openItems: string[];
  outputs: Record<number, string>;
  spend: number;
  wantsClaudeMd: boolean;
  outputName: string;
  lapsUsed: number;
  lapsCeiling: number;
};

export type Props = {
  projects: { id: string; name: string; status: string }[];
  models: { id: string; label: string; isClaude: boolean }[];
  defaultModelId: string | null;
  modelHoldReason: string | null;
  resume?: Resume;
};

/**
 * One interaction. Controls are addressed by their MESSAGE KEY, not by their
 * English text: `t("factoryV2.decide")` is resolved against the dictionary at
 * run time, so a wording change in `en.json` moves the selector with it and
 * this suite does not start failing on a translation edit.
 */
export type Step =
  | { click: string }                              // a button whose text is t(key)
  | { clickSelector: string }                      // a CSS selector, for unlabelled controls
  | { clickCard: string }                          // a workflow card, by workflow id
  | { type: string | null; value: string }         // by placeholder key; null = the only textarea
  | { select: string; value: string }              // a <select> under the label whose text is t(key)
  | { attach: [string, number][] }                 // [name, bytes] into the file input
  | { tick: number }                               // advance the virtual clock, in ms
  | { snap: string };                              // capture an intermediate snapshot

export type Scenario = {
  id: string;
  /** What this state exists to pin. Read as prose in the baseline. */
  pins: string;
  props: Props;
  /**
   * Per-action responses. A handler returns what the server action would;
   * the string "never" means a call that never settles, which is how the
   * in-flight states are reached.
   */
  script?: Record<string, ((...args: never[]) => unknown) | "never">;
  steps: Step[];
};
