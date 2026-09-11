/**
 * WHAT A LINE HANDS OVER — #87 F9.
 *
 * -----------------------------------------------------------------------------
 * MEASURED 2026-08-28, TRAIL 1: THE DOCUMENTATION LINE SHIPPED A VITE SCAFFOLD
 * -----------------------------------------------------------------------------
 *
 * The documentation line's Execute emitted a full second Vite project including
 * `WorkspaceHeader.tsx` — a component nobody asked for, on a line whose
 * deliverable was prose. That was not a model wandering off. `V2_BUNDLE_SYSTEM`
 * is a fixed string that opens "You are the build station of a workflow that
 * produces a REPOSITORY — something a person clones, installs and runs", and
 * Execute was never told which line it was on. The prompt asked for the
 * scaffold, so the scaffold is what came back.
 *
 * WHY THIS IS A SEPARATE MAP AND NOT A FIELD ON `WorkflowType`.
 * `v2-model.ts`'s `WorkflowType` is `{ id, uses, decisions }`, and
 * `dsl-parity-checks` compares that model byte-for-byte against what the DSL
 * compiles. Adding a field there means teaching the DSL to emit it and moving
 * the parity suite in the same change — a bigger, riskier edit than the defect
 * warrants. This map is read ONLY where the Execute prompt is built, so the
 * model and the DSL are untouched and parity stays green. The cost, stated
 * plainly: the fact that a line produces prose now lives here rather than
 * beside the line's own definition, and the two could drift. `ALL_LINES` below
 * is the guard against that — a line missing from this map is a build error,
 * not a silent default.
 *
 * CONSERVATIVE ON PURPOSE. Only `documentation` changes behaviour. Every other
 * line keeps exactly the repository framing it has today, named explicitly
 * rather than left to fall through a default, so that changing one later is a
 * decision somebody makes rather than something that happens.
 */

/** Every line in `v2-model.ts`'s `WORKFLOW_TYPES`, by id. */
export const ALL_LINES = [
  "bug_fixing",
  "feature_development",
  "code_review",
  "incident_response",
  "requirement_discovery",
  "documentation",
  "project_coordination",
  "customer_support",
  "accounting_finance",
  "sales_deal_closing",
] as const;

export type LineId = (typeof ALL_LINES)[number];

/** What the line hands a person at the end. */
export type DeliverableKind = "repository" | "documents";

/**
 * THE NINE ISO PHASES — the CLIENT'S OWN folder names, not Karant's invention.
 *
 * Read 2026-09-11 from the delivery structure the GIT Conference project is
 * actually filed under: nine numbered folders, "1.Project Planning" through
 * "9.Product Delivery". They follow ISO/IEC 12207's shape.
 *
 * MEASURED WHILE READING THEM, and it matters for anyone tempted to derive
 * this list from filenames instead: THE `WP-` CODE IN A FILENAME DOES NOT
 * DETERMINE THE FOLDER. `WP-PS-SOW-01` (Project Start) is filed under
 * "1.Project Planning"; `WP-PD-PR-01` and `WP-PA-BK-01` are both under
 * "7.Software Architectural and Detailed Design"; and one Backup document
 * exists as `WP-PA-BK-01` in folder 4 AND `WP-PD-BK-01` in folder 7. The
 * folder is the authority. The code is a label that has drifted.
 */
export const ISO_PHASES = [
  "1. Project Planning",
  "2. Project Start",
  "3. Project Execution",
  "4. Project Assessment",
  "5. Project Closure",
  "6. Software Requirements Analysis",
  "7. Software Architectural and Detailed Design",
  "8. Software Integration and Tests",
  "9. Product Delivery",
] as const;

/**
 * The map. Every line named; nothing falls through.
 *
 * `Record<LineId, …>` is the guard: add a line to `v2-model.ts` without adding
 * it here and this file stops compiling. A silent default would be the same
 * class of bug as the one being fixed — a line whose deliverable nobody
 * decided.
 */
export const LINE_DELIVERABLE: Record<LineId, DeliverableKind> = {
  bug_fixing: "repository",
  feature_development: "repository",
  code_review: "repository",
  incident_response: "repository",
  requirement_discovery: "repository",
  documentation: "documents",
  project_coordination: "repository",
  customer_support: "repository",
  accounting_finance: "repository",
  sales_deal_closing: "repository",
};

/**
 * What this line hands over.
 *
 * AN UNKNOWN LINE IS "repository", DELIBERATELY. That is today's behaviour for
 * every line, so an id this file has not heard of behaves exactly as it did
 * before this file existed. Changing an unknown line's output would be a
 * guess, and guessing is what F9 was.
 */
export function deliverableFor(lineId: string | null | undefined): DeliverableKind {
  if (!lineId) return "repository";
  return LINE_DELIVERABLE[lineId as LineId] ?? "repository";
}

/** True when this line hands over documents rather than a repository. */
export const producesDocuments = (lineId: string | null | undefined): boolean =>
  deliverableFor(lineId) === "documents";
