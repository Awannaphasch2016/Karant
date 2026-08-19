/*
  PROTOTYPE — THROWAWAY. DOM smoke-driver for both /solver-prototype variants.

  Walks the ENTIRE scripted run in a happy-dom document with real timers:
  send the request, answer all six surfaces, and assert (a) the run reaches
  "Archive ready", (b) every resolved surface is locked, (c) statuses arrived
  without user input. Run via esbuild bundle — see run-harness.sh next door.
*/

import { Window } from "happy-dom";

const win = new Window({ url: "http://localhost/solver-prototype" });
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
    // node owns this global (e.g. navigator on newer node) — leave it
  }
}

// React and the components load AFTER the globals exist.
const { createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const { HandRolled } = await import("./HandRolled");
const { AssistantUi } = await import("./AssistantUi");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function buttons(): HTMLButtonElement[] {
  return Array.from(win.document.querySelectorAll("button")) as unknown as HTMLButtonElement[];
}
function buttonByText(text: string): HTMLButtonElement | undefined {
  return buttons().find((b) => (b.textContent ?? "").includes(text));
}
async function waitForButton(text: string, timeoutMs = 10000): Promise<HTMLButtonElement> {
  const startedAt = Date.now();
  for (;;) {
    const b = buttonByText(text);
    if (b) return b;
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`timed out waiting for button “${text}”. body: ${win.document.body.textContent?.slice(0, 800)}`);
    }
    await sleep(100);
  }
}
async function waitForText(text: string, timeoutMs = 10000): Promise<void> {
  const startedAt = Date.now();
  while (!(win.document.body.textContent ?? "").includes(text)) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`timed out waiting for text “${text}”. body: ${win.document.body.textContent?.slice(0, 800)}`);
    }
    await sleep(100);
  }
}

let passed = 0;
let failed = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}

/** Set a React-controlled input's value so React sees the change. */
function typeInto(input: HTMLInputElement, value: string) {
  const proto = Object.getPrototypeOf(input) as object;
  const desc = Object.getOwnPropertyDescriptor(proto, "value");
  if (desc?.set) desc.set.call(input, value);
  else input.value = value;
  input.dispatchEvent(new win.Event("input", { bubbles: true }) as unknown as Event);
}

async function walkSurfaces(variant: string) {
  // s1 + s1b — prototype picks
  (await waitForButton("B — Product-modern")).click();
  (await waitForButton("B2 — Warm neutrals")).click();
  // s2 — slider confirm (default value)
  (await waitForButton("Confirm threshold")).click();
  // s3 — options
  (await waitForButton("Anonymise")).click();
  // s4 — incident
  (await waitForButton("Apply remediation")).click();
  // s5 — acceptance
  (await waitForButton("Accept")).click();
  await waitForText("Archive ready");

  const body = win.document.body.textContent ?? "";
  check(`${variant}: run completed to “Archive ready”`, body.includes("Archive ready"));
  check(`${variant}: statuses arrived without user typing`, body.includes("Station 9 · Verify"));
  check(`${variant}: decision-point ids rendered`, body.includes("feature_development.design_tradeoffs"));
  check(`${variant}: resolutions locked and visible`, body.includes("Resolved: B2") && body.includes("Resolved: apply"));
  check(`${variant}: AI_DRAFT_BANNER_BUILT on the acceptance card`, body.includes("Karant ran a build for this"));
  const pick = buttonByText("B — Product-modern");
  check(`${variant}: a resolved surface's controls are disabled`, Boolean(pick?.disabled));
}

async function runVariant(name: string, element: React.ReactElement) {
  console.log(`\n— ${name} —`);
  win.document.body.innerHTML = "<div id='root'></div>";
  const root = createRoot(win.document.getElementById("root") as unknown as HTMLElement);
  root.render(element);
  await sleep(200);
  return root;
}

// ---- Variant A: hand-rolled ------------------------------------------------
{
  const root = await runVariant("hand-rolled", createElement(HandRolled));
  const send = await waitForButton("Send");
  check("hand-rolled: composer prefilled", (win.document.querySelector("input")?.value ?? "").includes("customer portal"));
  send.click();
  await walkSurfaces("hand-rolled");
  root.unmount();
}

// ---- Variant B: assistant-ui ------------------------------------------------
{
  const root = await runVariant("assistant-ui", createElement(AssistantUi));
  const input = win.document.querySelector("input, textarea") as unknown as HTMLInputElement | null;
  check("assistant-ui: composer rendered", Boolean(input));
  if (input) typeInto(input, "Build us a customer portal from this brief.");
  await sleep(100);
  const send = buttonByText("Send");
  check("assistant-ui: send button rendered", Boolean(send));
  send?.click();
  await walkSurfaces("assistant-ui");
  root.unmount();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
