/*
  PROTOTYPE — DOM smoke-driver for the DSL-driven showcase. Walks the entire
  scenario in happy-dom with real timers: send the request, answer all six
  surfaces, and assert the transcript AND the on-page gap findings.

  Run (bundled — node cannot parse JSX):
    npx esbuild "src/app/(app)/solver-showcase/harness.tsx" --bundle \
      --platform=node --format=esm --alias:@=./src --jsx=automatic \
      --banner:js="import { createRequire } from 'module'; const require = createRequire(import.meta.url);" \
      --outfile=/tmp/showcase-harness.mjs && node /tmp/showcase-harness.mjs
*/

import { Window } from "happy-dom";

/* ?internal=1 — the gap panel hides for client demos; the harness tests it. */
const win = new Window({ url: "http://localhost/solver-showcase?internal=1" });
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
const { ShowcaseClient } = await import("./ShowcaseClient");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const body = () => win.document.body.textContent ?? "";

function buttonByText(text: string): HTMLButtonElement | undefined {
  return (Array.from(win.document.querySelectorAll("button")) as unknown as HTMLButtonElement[]).find(
    (b) => (b.textContent ?? "").includes(text),
  );
}
async function clickWhenPresent(text: string, timeoutMs = 10000) {
  const startedAt = Date.now();
  for (;;) {
    const b = buttonByText(text);
    if (b) return b.click();
    if (Date.now() - startedAt > timeoutMs) throw new Error(`no button “${text}”. body: ${body().slice(0, 500)}`);
    await sleep(100);
  }
}
async function waitForText(text: string, timeoutMs = 10000) {
  const startedAt = Date.now();
  while (!body().includes(text)) {
    if (Date.now() - startedAt > timeoutMs) throw new Error(`no text “${text}”. body: ${body().slice(0, 500)}`);
    await sleep(100);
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
root.render(createElement(ShowcaseClient));
await sleep(200);

/* The gap panel renders BEFORE the run — it is derived, not observed. */
check("gap panel: four findings, counted on the page", body().includes("could not derive about this scenario (4)"));
check("gap panel: names the interruption", body().includes("no decision_point"));
check("gap panel: names the reorder", body().includes("ask order is an execution trace"));

(buttonByText("Send") as HTMLButtonElement).click();
await clickWhenPresent("B — Product-modern");
await clickWhenPresent("B2 — Warm neutrals");
await clickWhenPresent("Confirm threshold");
await clickWhenPresent("Anonymise");
await clickWhenPresent("Apply remediation");
await clickWhenPresent("Accept");
await waitForText("Archive ready");

check("run completed to “Archive ready”", body().includes("Archive ready"));
check("derived station status rendered (org model's line)", body().includes("Station 6 · decide — feature_development.design_tradeoffs raised"));
check("derived decision-point chips rendered", body().includes("feature_development.release_readiness"));
check("interruption chip says loop, not a decision", body().includes("reason: loop — no decision_point"));
check("shape chips rendered from the DSL", body().includes("· comparison") && body().includes("· approval"));
check("resolutions locked", body().includes("Resolved: B2") && body().includes("Resolved: apply"));
check("AI_DRAFT_BANNER_BUILT verbatim on acceptance", body().includes("Karant ran a build for this"));

root.unmount();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
