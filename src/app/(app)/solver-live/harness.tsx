/*
  PROTOTYPE — DOM smoke-driver for the LIVE driver's logic, actions MOCKED.

  What this proves: LiveClient's control flow — station loop in the DSL's
  order, the Execute iteration (mock forces a not-done pass), the
  Verify→incident→repair path (mock forces one blocking finding), decisions
  recorded with the right ids at the right stations, choices appended to the
  brief later stations receive, and the download turn at the end.

  What it CANNOT prove: the real actions' behaviour under a session — that is
  /factory-v2's and the API commit's already-verified ground. Run via
  run-live-harness.mjs, which aliases ../factory-v2/actions to actions.mock.
*/

import { Window } from "happy-dom";

const win = new Window({ url: "http://localhost/solver-live" });
const g = globalThis as Record<string, unknown>;
g.window = win;
for (const key of [
  "document", "navigator", "HTMLElement", "HTMLInputElement", "Element", "Node",
  "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame",
  "MutationObserver", "ResizeObserver", "IntersectionObserver", "CustomEvent",
  "Event", "KeyboardEvent", "MouseEvent", "InputEvent", "DOMRect", "location", "history",
]) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Object.defineProperty(g, key, { value: (win as any)[key], configurable: true, writable: true });
  } catch {
    // node owns this global — leave it
  }
}

const { createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const { LiveClient } = await import("./LiveClient");
const { mockLog } = await import("./actions.mock");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const body = () => win.document.body.textContent ?? "";

function buttonByText(text: string): HTMLButtonElement | undefined {
  return (Array.from(win.document.querySelectorAll("button")) as unknown as HTMLButtonElement[]).find(
    (b) => (b.textContent ?? "").includes(text),
  );
}
async function clickWhenPresent(text: string, timeoutMs = 8000) {
  const startedAt = Date.now();
  for (;;) {
    const b = buttonByText(text);
    if (b) return b.click();
    if (Date.now() - startedAt > timeoutMs) throw new Error(`no button “${text}”. body: ${body().slice(0, 600)}`);
    await sleep(50);
  }
}
async function waitForText(text: string, timeoutMs = 8000) {
  const startedAt = Date.now();
  while (!body().includes(text)) {
    if (Date.now() - startedAt > timeoutMs) throw new Error(`no text “${text}”. body: ${body().slice(0, 600)}`);
    await sleep(50);
  }
}

let passed = 0;
let failed = 0;
function check(label: string, ok: boolean) {
  if (ok) passed++;
  else failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
}

win.document.body.innerHTML = "<div id='root'></div>";
const root = createRoot(win.document.getElementById("root") as unknown as HTMLElement);
root.render(
  createElement(LiveClient, { projects: [{ id: "mock-project", name: "Mock Project" }] }),
);
await sleep(150);

(buttonByText("Send") as HTMLButtonElement).click();

/* interpret (3): the threshold slider comes first in station order. */
await clickWhenPresent("Confirm threshold");
/* decide (6): the design trio. */
await clickWhenPresent("B — Product-modern");
await clickWhenPresent("B2 — Warm neutrals");
await clickWhenPresent("Anonymise");
/* verify (9): mock forces one blocking finding → the incident surface. */
await clickWhenPresent("Apply repair pass");
/* confirm (10): acceptance. */
await clickWhenPresent("Accept — package the archive");
await waitForText("solver-live-demo.zip");

check("run started against the chosen project", mockLog[0] === "startRun feature_development project=mock-project");
check("stations advanced in the DSL's order", (() => {
  const seq = mockLog.filter((l) => l.startsWith("advance ")).map((l) => Number(l.split(" ")[1]));
  return JSON.stringify(seq) === JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
})());
check("Execute looped: a not-done pass forced a second call", mockLog.filter((l) => l.startsWith("runStation 8")).length >= 3);
check("Verify's blocking finding raised the incident and a repair reran Execute+Verify",
  mockLog.filter((l) => l.startsWith("runStation 9")).length === 2 && body().includes("Repair pass"));
check("all five decisions recorded with real ids", (() => {
  const recs = mockLog.filter((l) => l.startsWith("recordDecision"));
  return (
    recs.length === 5 &&
    recs[0] === "recordDecision requirements_scope@3" &&
    recs.slice(1, 4).every((r) => r === "recordDecision design_tradeoffs@6") &&
    recs[4] === "recordDecision release_readiness@10"
  );
})());
check("choices steer later stations: brief grows after each decision", (() => {
  const briefs = mockLog.filter((l) => l.startsWith("runStation")).map((l) => Number(l.match(/brief=(\d+)ch/)?.[1] ?? 0));
  return briefs[briefs.length - 1] > briefs[0];
})());
check("finish then package, in that order",
  mockLog.indexOf("finishRun") > -1 && mockLog.findIndex((l) => l.startsWith("packageRun")) > mockLog.indexOf("finishRun"));
check("the download turn rendered", body().includes("solver-live-demo.zip") && body().includes("KB"));
check("resolved surfaces locked", Boolean(buttonByText("B — Product-modern")?.disabled));

root.unmount();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
