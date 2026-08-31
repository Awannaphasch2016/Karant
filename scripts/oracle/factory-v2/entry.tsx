/**
 * What the oracle loads. One module, so esbuild produces one bundle holding
 * the component, its real dependencies, and the recorder in place of the three
 * server-action modules.
 *
 * `react` and `react-dom` stay EXTERNAL so the bundle and the runner share one
 * React instance — two copies would give "invalid hook call" and the oracle
 * would be testing its own plumbing.
 */
export { FactoryV2 } from "@/app/(app)/factory-v2/FactoryV2";
export type { ProjectOption, ModelOption, ResumeState } from "@/app/(app)/factory-v2/FactoryV2";
export { I18nProvider } from "@/lib/i18n/provider";
export { WORKFLOW_TYPES, FUNCTION_IDS, functionNumber, modelStations } from "@/lib/factory/v2-model";
export { resetCalls, getCalls, setScript } from "./stub-actions.ts";
