/**
 * The seam the oracle cuts at: every module FactoryV2.tsx reaches the server
 * through, replaced by a recorder.
 *
 * There are exactly three such modules — `./actions` (the V2 run loop),
 * `../factory/[orgSlug]/attach-actions` (the upload path) and
 * `@/app/(app)/build-actions` (read by BuildPanel). Nothing else in the
 * component's import graph opens a socket, reads a cookie or touches Postgres;
 * everything else is pure (`v2-model`, `chain-walk`, `v2-loop`, `key`,
 * `config`) or presentational (`Ribbon`, the i18n provider).
 *
 * Two things are recorded, and the second is the half that matters:
 *
 *   1. that a call happened at all, and
 *   2. the ORDER calls happened in, with their arguments verbatim.
 *
 * A structural move can preserve every rendered pixel and still reorder two
 * effects, or send a station number that is one lower, or fire `advance`
 * twice. None of that shows up in a DOM snapshot. It shows up here.
 *
 * Responses are scripted per scenario rather than canned here, because what a
 * station returns is what drives the next render — `r.done`, `r.blocking`,
 * `r.askRaised` each open a different branch, and a single canned reply would
 * leave most of the component unreachable.
 */

export type Call = { fn: string; args: unknown[] };

const calls: Call[] = [];
type Handler = ((...args: never[]) => unknown) | "never";
let script: Record<string, Handler> = {};

export function resetCalls() {
  calls.length = 0;
}
export function getCalls(): Call[] {
  return calls.map((c) => ({ fn: c.fn, args: c.args }));
}
export function setScript(next: Record<string, Handler>) {
  script = next;
}

/* A File cannot be JSON-stringified usefully, and a FormData even less so.
   Both are reduced to the facts the component actually acts on. */
function describe(v: unknown): unknown {
  if (typeof v === "function") return "[function]";
  if (v instanceof Error) return `[Error ${v.message}]`;
  if (typeof FormData !== "undefined" && v instanceof FormData) {
    const out: Record<string, unknown> = {};
    for (const [k, val] of (v as FormData).entries()) {
      out[k] = typeof val === "string" ? val : `[File ${(val as File).name}]`;
    }
    return { FormData: out };
  }
  if (typeof File !== "undefined" && v instanceof File) return `[File ${v.name}]`;
  if (Array.isArray(v)) return v.map(describe);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as object).sort()) {
      out[k] = describe((v as Record<string, unknown>)[k]);
    }
    return out;
  }
  return v;
}

function record<T>(fn: string, args: unknown[], fallback: T): Promise<T> {
  calls.push({ fn, args: args.map(describe) });
  const handler = script[fn];
  /* "never" is a call that never settles. It is the only way to hold the
     component in its in-flight states — `working`, `attaching`, `packing` —
     which are three of the states a person actually sees. */
  if (handler === "never") return new Promise<T>(() => {});
  const value = handler ? (handler as (...a: unknown[]) => unknown)(...args) : fallback;
  return Promise.resolve(value as T);
}

/* ---- ./actions (the V2 run loop) ---------------------------------------- */

export async function startRun(input: unknown) {
  return record("startRun", [input], { ok: true, runId: "run-0000" });
}
export async function advance(runId: string, station: number) {
  return record("advance", [runId, station], { ok: true });
}
export async function recordDecision(runId: string, decision: string, station: number) {
  return record("recordDecision", [runId, decision, station], { ok: true });
}
export async function finishRun(runId: string) {
  return record("finishRun", [runId], { ok: true });
}
export async function runStation(input: unknown) {
  return record("runStation", [input], { ok: true, text: "STUB OUTPUT" });
}
export async function packageRun(input: unknown) {
  return record("packageRun", [input], {
    ok: true, filename: "stub.zip", url: "https://example.invalid/stub.zip", bytes: 1024,
  });
}
export async function sendBack(runId: string, station: number, reason: string) {
  return record("sendBack", [runId, station, reason], { ok: true });
}
export async function correctStation(runId: string, station: number, text: string) {
  return record("correctStation", [runId, station, text], { ok: true });
}

/* ---- ../factory/[orgSlug]/attach-actions -------------------------------- */

export async function attachToRun(runId: string, form: unknown) {
  return record("attachToRun", [runId, form], { ok: true });
}

/* ---- @/app/(app)/build-actions ------------------------------------------ */

export async function readBuild(runId: string) {
  return record("readBuild", [runId], { log: null, unavailable: "stub: no build here" });
}
